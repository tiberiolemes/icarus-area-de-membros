import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { rpc, throttle, type Dependencies } from "../_shared/client.ts";
import { imageSize, matchesSignature } from "../_shared/files.ts";
import { HttpError } from "../_shared/http.ts";

type Claim = { items: { id: string; url: string; path: string | null }[]; trash: string[] };
type Storage = ReturnType<SupabaseClient["storage"]["from"]>;
/** O caminho da imagem guardada; null é site sem imagem; "retry" tenta de novo em 1 h, sem tirar a imagem guardada. */
type Found = string | null | "retry";

const bucket = "icarus-brand";
const types = [["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"], ["image/gif", "gif"]] as const;
const htmlLimit = 512 * 1024, imageLimit = 1024 * 1024, maxSide = 4096, maxRedirects = 3;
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

/** GET com redirecionamento manual: no máximo 3, cada destino conferido de novo, 5 segundos por pedido. null é endereço recusado. */
async function follow(d: Dependencies, start: URL, accept: string) {
  let url = start;
  for (let hop = 0; ; hop++) {
    const response = await d.fetch(url, { redirect: "manual", headers: { Accept: accept, "User-Agent": "Icarus" }, signal: AbortSignal.timeout(5_000) });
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

/** A prévia de um site: a página (HTML, até 512 KB), a imagem dela (até 1 MB, PNG, JPEG, WebP ou GIF pela assinatura, até
 * 4096 px de cada lado) e o envio ao bucket. Imagem igual à guardada fica com o caminho de hoje, sem novo envio. */
async function sitePreview(d: Dependencies, storage: Storage, link: string, current: string | null): Promise<Found> {
  const start = allowedUrl(link);
  const page = start && await follow(d, start, "text/html,application/xhtml+xml");
  if (!page) return null;
  const pageStatus = status(page.response);
  if (pageStatus !== "ok" || !/^\s*(text\/html|application\/xhtml\+xml)\s*(;|$)/i.test(page.response.headers.get("content-type") ?? "")) {
    await page.response.body?.cancel().catch(() => {});
    return pageStatus === "retry" ? "retry" : null;
  }
  // A primeira candidata que passa na conferência do endereço; uma og:image em http não esconde a twitter:image em https.
  const imageUrl = imageCandidates(new TextDecoder().decode(await readUpTo(page.response, htmlLimit, true) ?? undefined))
    .map((source) => allowedUrl(source, page.url.href)).find(Boolean);
  const image = imageUrl && await follow(d, imageUrl, "image/*");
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
  const found = await Promise.all(items.map(({ url, path }) => sitePreview(d, storage, url, path).catch((error): Found => {
    if (!siteFailure(error)) console.warn(`A Edge shelf falhou ao ler a prévia de ${url}: ${error instanceof Error ? error.message : String(error)}`);
    return "retry";
  })));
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
