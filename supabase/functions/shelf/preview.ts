import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { rpc, throttle, type Dependencies } from "../_shared/client.ts";
import { gifFrames, imageSize, matchesSignature } from "../_shared/files.ts";
import { HttpError } from "../_shared/http.ts";

type Claim = { items: { id: string; url: string; path: string | null }[]; trash: string[] };
type Storage = ReturnType<SupabaseClient["storage"]["from"]>;
/** O caminho da imagem guardada; null é site sem imagem; "retry" tenta de novo em 1 h, sem tirar a imagem guardada. */
type Found = string | null | "retry";

const bucket = "icarus-brand";
const types = [["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"], ["image/gif", "gif"]] as const;
const htmlLimit = 512 * 1024, imageLimit = 1024 * 1024, maxSide = 4096, maxRedirects = 3, maxImages = 3;
// Ordem de preferência; property e name valem igual.
const imageKeys = ["og:image", "og:image:secure_url", "twitter:image"];

/** Endereço que a Edge aceita pedir: https na porta padrão, sem usuário e senha, com nome de host que tenha ponto, sem IP
 * e fora de localhost, .localhost, .local e .internal. O WHATWG URL já normaliza IPv4 escrito de outro jeito (127.1, 0x7f.0.0.1). */
export function allowedUrl(value: string, base?: string): URL | null {
  let url: URL;
  try { url = new URL(value, base); } catch { return null; }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (url.protocol !== "https:" || url.port || url.username || url.password || !host.includes(".") || host.startsWith("[")
    || /^[\d.]+$/.test(host) || /(^|\.)(localhost|local|internal)$/.test(host)) return null;
  return url;
}

// Faixas IPv4 fora da internet pública: não especificado, privadas, CGNAT, loopback, link-local, protocolos do IETF, documentação,
// benchmark e, em 224.0.0.0/3, multicast, reservada e broadcast.
const ipv4 = (text: string) => {
  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text)?.slice(1).map(Number);
  return parts?.every((part) => part < 256) ? parts.reduce((n, part) => n * 256 + part, 0) : undefined;
};
const reserved = ["0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24",
  "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/3"].map((range) => [ipv4(range.split("/")[0])!, 2 ** (32 - Number(range.split("/")[1]))]);
const reservedV4 = (n: number) => reserved.some(([base, size]) => Math.floor(n / size) === Math.floor(base / size));

/** Endereço resolvido que a Edge não pede. No IPv4, as faixas acima (e texto fora do formato). No IPv6, tudo fora do unicast global
 * (2000::/3), o que cobre ::, ::1, fc00::/7, fe80::/10 e ff00::/8, o Teredo (2001::/32), que esconde o IPv4, e a documentação
 * (2001:db8::/32); o IPv4 mapeado (::ffff:0:0/96), o do NAT64 (64:ff9b::/96) e o do 6to4 (2002::/16, bits 16 a 47) valem pelo IPv4
 * de dentro. O WHATWG URL normaliza o IPv6 (minúsculas, hexadecimal, zeros comprimidos) e recusa o que não for um. */
function internalAddress(ip: string) {
  if (!ip.includes(":")) { const n = ipv4(ip); return n === undefined || reservedV4(n); }
  let host: string;
  try { host = new URL(`http://[${ip}]/`).hostname.slice(1, -1); } catch { return true; }
  // Os 8 grupos de 16 bits, com o "::" expandido.
  const [head, tail] = host.split("::"), left = head ? head.split(":") : [], right = tail ? tail.split(":") : [];
  const g = [...left, ...Array(8 - left.length - right.length).fill("0"), ...right].map((group) => parseInt(group, 16));
  const zero = (from: number, to: number) => g.slice(from, to).every((group) => group === 0);
  if ((zero(0, 5) && g[5] === 0xffff) || (g[0] === 0x64 && g[1] === 0xff9b && zero(2, 6))) return reservedV4(g[6] * 65536 + g[7]);
  if (g[0] === 0x2002) return reservedV4(g[1] * 65536 + g[2]);
  return (g[0] & 0xe000) !== 0x2000 || (g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8));
}

/** O runtime sem Deno.resolveDns, ou sem permissão de rede para ele: a rodada adia as prévias e avisa uma vez no log. */
class NoResolver extends Error {}
/** Erro do Deno.resolveDns que não é tipo sem registro nem falta de resolvedor; a mensagem é só o nome do erro. É falha do site
 * (TypeError) para o item, e a rodada registra o primeiro, para um resolvedor quebrado aparecer no log. */
class DnsError extends TypeError {}
const unavailable = (error: unknown) => error instanceof Error && ["NotCapable", "PermissionDenied", "NotSupported"].includes(error.name);

/** Antes de cada pedido, os endereços A e AAAA do nome. false é nome que resolve para a rede interna (127.0.0.1.nip.io, DNS do
 * atacante), mesmo entre endereços públicos. Nome sem endereço ou outro erro do DNS em um dos tipos vira falha do site, e o item tenta
 * de novo; NotFound é só o tipo sem registro, como o AAAA de quem tem só IPv4. O fetch resolve o nome outra vez, então um DNS que troca
 * a resposta entre os dois (rebinding) ainda passa. */
async function publicName(d: Dependencies, host: string, signal: AbortSignal) {
  if (!d.resolveDns) throw new NoResolver();
  const answers = await Promise.allSettled((["A", "AAAA"] as const).map((type) => d.resolveDns!(host, type, { signal })));
  const errors = answers.flatMap((answer) => answer.status === "rejected" ? [answer.reason] : []);
  if (errors.some(unavailable)) throw new NoResolver();
  const unexpected = errors.find((error) => !(error instanceof Error && error.name === "NotFound"));
  if (unexpected !== undefined) throw new DnsError(unexpected instanceof Error ? unexpected.name : typeof unexpected);
  const addresses = answers.flatMap((answer) => answer.status === "fulfilled" ? answer.value : []);
  if (!addresses.length) throw new TypeError(`${host} sem endereço.`);
  return !addresses.some(internalAddress);
}

/** GET com redirecionamento manual: no máximo 3, cada destino conferido de novo, pelo endereço e pelo DNS, 5 segundos por pedido com
 * a consulta ao DNS. null é endereço recusado. */
async function follow(d: Dependencies, start: URL, accept: string) {
  let url = start;
  for (let hop = 0; ; hop++) {
    const signal = AbortSignal.timeout(5_000);
    if (!await publicName(d, url.hostname, signal)) return null;
    const response = await d.fetch(url, { redirect: "manual", headers: { Accept: accept, "User-Agent": "Icarus" }, signal });
    if (![301, 302, 303, 307, 308].includes(response.status)) return { response, url };
    await response.body?.cancel().catch(() => {});
    const next = hop < maxRedirects ? allowedUrl(response.headers.get("location") ?? "", url.href) : null;
    if (!next) return null;
    url = next;
  }
}

/** Até `limit` bytes do corpo. Acima disso, `cut` devolve o começo e, sem ele, null; o resto não é baixado. */
async function readUpTo(response: Response, limit: number, cut: boolean) {
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader && size <= limit) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  if (size > limit) {
    await reader?.cancel().catch(() => {});
    if (!cut) return null;
  }
  const bytes = new Uint8Array(size);
  chunks.reduce((offset, chunk) => (bytes.set(chunk, offset), offset + chunk.length), 0);
  return bytes.subarray(0, limit);
}

/** Falha passageira (prazo, 408, 429, 5xx) tenta de novo; outro status sem sucesso é site sem imagem. */
const status = (response: Response) => response.ok ? "ok" : [408, 429].includes(response.status) || response.status >= 500 ? "retry" : "none";

const entities: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
const decode = (text: string) => text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|quot|apos|lt|gt));/gi, (all, dec, hex, name) => {
  if (name) return entities[name.toLowerCase()];
  const code = dec ? Number(dec) : parseInt(hex, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

/** As imagens de compartilhamento do HTML, na ordem de preferência: as og:image, depois as og:image:secure_url e as twitter:image,
 * com property ou name e o valor entre aspas simples, duplas ou sem aspas. Só lê até o último `>` e ignora tag acima de 4 KB,
 * para o custo crescer em linha com o HTML. */
export function imageCandidates(html: string) {
  const found = new Map<string, string[]>(imageKeys.map((key) => [key, []]));
  for (const [tag] of html.slice(0, html.lastIndexOf(">") + 1).matchAll(/<meta\b[^>]*>/gi)) {
    if (tag.length > 4096) continue;
    const attrs: Record<string, string> = {};
    for (const m of tag.matchAll(/(?<=[\s"'/])(property|name|content)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)) attrs[m[1].toLowerCase()] ??= m[2] ?? m[3] ?? m[4];
    const key = (attrs.property ?? attrs.name ?? "").trim().toLowerCase(), content = decode(attrs.content ?? "").trim();
    if (content) found.get(key)?.push(content);
  }
  return imageKeys.flatMap((key) => found.get(key)!);
}

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");

/** Uma imagem candidata: até 1 MB, PNG, JPEG, WebP ou GIF de um quadro pela assinatura, até 4096 px de cada lado. null é endereço
 * recusado ou imagem que não serve, e a Edge passa à candidata seguinte; "retry" é falha passageira. */
async function siteImage(d: Dependencies, url: URL) {
  const image = await follow(d, url, "image/*");
  if (!image) return null;
  const imageStatus = status(image.response);
  if (imageStatus !== "ok" || Number(image.response.headers.get("content-length")) > imageLimit) {
    await image.response.body?.cancel().catch(() => {});
    return imageStatus === "retry" ? "retry" : null;
  }
  const bytes = await readUpTo(image.response, imageLimit, false);
  // O tipo vem da assinatura do arquivo, nunca só do content-type do site.
  const type = bytes && types.find(([mime]) => matchesSignature(mime, bytes));
  if (!bytes || !type) return null;
  const size = imageSize(type[0], bytes);
  if (!size || !size.width || !size.height || size.width > maxSide || size.height > maxSide) return null;
  // GIF animado fica de fora: o cartão não tem como pausar a animação.
  return type[0] === "image/gif" && gifFrames(bytes) > 1 ? null : { bytes, type };
}

/** A prévia de um site: a página (HTML, até 512 KB), a primeira imagem dela que serve, entre até 3 endereços diferentes, e o envio ao
 * bucket. Imagem igual à guardada fica com o caminho de hoje, sem novo envio. */
async function sitePreview(d: Dependencies, storage: Storage, link: string, current: string | null): Promise<Found> {
  const start = allowedUrl(link);
  const page = start && await follow(d, start, "text/html,application/xhtml+xml");
  if (!page) return null;
  const pageStatus = status(page.response);
  if (pageStatus !== "ok" || !/^\s*(text\/html|application\/xhtml\+xml)\s*(;|$)/i.test(page.response.headers.get("content-type") ?? "")) {
    await page.response.body?.cancel().catch(() => {});
    return pageStatus === "retry" ? "retry" : null;
  }
  // As candidatas que passam na conferência do endereço, sem repetir; uma og:image em http não esconde a twitter:image em https,
  // e a imagem recusada (DNS interno, tipo, tamanho, GIF animado) dá lugar à seguinte.
  const sources = imageCandidates(new TextDecoder().decode(await readUpTo(page.response, htmlLimit, true) ?? undefined))
    .map((source) => allowedUrl(source, page.url.href)?.href).filter((href) => href !== undefined);
  let found: Awaited<ReturnType<typeof siteImage>> = null;
  for (const href of [...new Set(sources)].slice(0, maxImages)) if ((found = await siteImage(d, new URL(href)))) break;
  if (found === "retry" || !found) return found;
  const { bytes, type } = found;
  const hash = hex(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 16);
  if (current?.startsWith(`shelf/${hash}-`)) return current;
  const path = `shelf/${hash}-${crypto.randomUUID().slice(0, 8)}.${type[1]}`;
  const sent = await storage.upload(path, bytes, { contentType: type[0], cacheControl: "31536000", upsert: false });
  // Bucket recusando (configuração, permissão, fora do ar) pararia as prévias sem rastro; o aviso vai ao log, sem chaves.
  if (sent.error) console.warn(`A Edge shelf não gravou a prévia no bucket icarus-brand: ${sent.error.message}`);
  return sent.error ? "retry" : path;
}

// Rede e prazo são falhas do site; outra exceção é defeito e precisa aparecer no log.
const siteFailure = (error: unknown) => error instanceof TypeError || (error instanceof DOMException && ["TimeoutError", "AbortError"].includes(error.name));

/** Uma rodada das prévias: o banco reserva até 5 sites vencidos e entrega a lixeira; os sites são consultados juntos, para a
 * rodada caber no tempo da Edge, e o resultado vai num save só. Devolve quantos itens mudaram de imagem. */
export async function refreshPreviews(d: Dependencies, admin: SupabaseClient): Promise<number> {
  const { items, trash }: Claim = await throttle(admin, "app_shelf_preview_claim");
  if (!items.length && !trash.length) return 0;
  const storage = admin.storage.from(bucket);
  // Arquivo que não sai agora continua na lixeira e volta em 1 h.
  const removal = trash.length ? (await storage.remove(trash).catch((error) => ({ error }))).error : null;
  if (removal) console.warn(`A Edge shelf não apagou a lixeira de prévias do bucket icarus-brand: ${removal instanceof Error ? removal.message : String(removal)}`);
  const removed = trash.length && !removal ? trash : [];
  let noResolver = false, dnsError = "";
  const found = await Promise.all(items.map(({ url, path }) => sitePreview(d, storage, url, path).catch((error): Found => {
    if (error instanceof NoResolver) noResolver = true;
    else if (error instanceof DnsError) dnsError ||= error.message;
    else if (!siteFailure(error)) console.warn(`A Edge shelf falhou ao ler a prévia de ${url}: ${error instanceof Error ? error.message : String(error)}`);
    return "retry";
  })));
  if (noResolver) console.warn("A Edge shelf não conferiu o DNS dos sites (Deno.resolveDns indisponível ou sem permissão de rede) e deixou as prévias para daqui a 1 h, sem pedir nada aos sites.");
  if (dnsError) console.warn(`A Edge shelf recebeu um erro do Deno.resolveDns (${dnsError}) e deixou para daqui a 1 h os sites em que ele aconteceu.`);
  const results = items.map(({ id, url }, i) => found[i] === "retry" ? { id, url, retry: true } : { id, url, path: found[i] });
  const sent = found.filter((path, i): path is string => typeof path === "string" && path !== "retry" && path !== items[i].path);
  try { return await rpc(admin, "app_shelf_preview_save", { p_results: results, p_removed: removed }); }
  catch (error) {
    // Recusa do banco (4xx) não gravou nada, então os arquivos novos saem já. Falha ambígua (rede, 503) pode ter gravado
    // antes de a resposta se perder; os arquivos ficam, e a varredura do claim leva à lixeira o que nenhum item usar.
    if (sent.length && error instanceof HttpError && error.status < 500) {
      const failed = (await storage.remove(sent).catch((failure) => ({ error: failure }))).error;
      if (failed) console.warn(`A Edge shelf não apagou do bucket icarus-brand as prévias recusadas pelo banco: ${failed instanceof Error ? failed.message : String(failed)}`);
    }
    throw error;
  }
}
