import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import type { Dependencies } from "../_shared/client.ts";
import { imageSize, matchesSignature } from "../_shared/files.ts";
import { HttpError, sha256 } from "../_shared/http.ts";
import { normalizeBrandSvg } from "../upload/svg.ts";

export type ShareCard = { name: string; title: string; description: string; facts: string[]; color: string; logo: { type: "image/png" | "image/svg+xml"; bytes: Uint8Array } | null };
const bucket = "icarus-brand";
const unavailable = () => new HttpError(503, "SERVICE_UNAVAILABLE", "Imagem de compartilhamento indisponível. Tente novamente.");

// Mesmas saídas do catálogo (src/pages/catalog.tsx); o html.ts da Edge usa estas.
export const lessonCount = (count: number) => `${count} ${count === 1 ? "aula" : "aulas"}`;
export function courseDuration(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ""}` : `${minutes} min`;
}
const averageFormat = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export function ratingText(rating: { average: number; count: number }) {
  const average = averageFormat.format(rating.average), count = `${rating.count.toLocaleString("pt-BR")} avaliações`;
  return { visible: `${average} · ${count}`, spoken: `Nota ${average} de 5, ${count}` };
}
// O servidor só manda a nota com 5 avaliações ou mais.
export function shareFacts(input: { course_count?: number; item_count?: number; lesson_count?: number; duration_seconds?: number; rating?: { average: number; count: number } | null }) {
  const { course_count, item_count, lesson_count, duration_seconds, rating } = input;
  return [
    course_count ? `${course_count} ${course_count === 1 ? "curso" : "cursos"}` : "",
    item_count ? `${item_count} ${item_count === 1 ? "item" : "itens"}` : "",
    lesson_count ? lessonCount(lesson_count) : "",
    duration_seconds ? courseDuration(duration_seconds) : "",
    rating ? `Nota ${ratingText(rating).visible}` : "",
  ].filter(Boolean);
}

const size = (text: string) => [...text].length;
const cut = (text: string, max: number) => [...text].slice(0, max).join("");
/** Quebra por número de caracteres, só em espaço. Controles e invisíveis saem antes: o XML 1.0 recusa controles e eles não aparecem no texto. */
export function shareLines(text: string, perLine: number, lines: number) {
  const words = text.normalize("NFC").replace(/[\p{Cc}\u2028\u2029]/gu, " ").replace(/[\p{Cf}\p{Cs}\ufffe\uffff]/gu, "")
    .split(/\s+/).filter(Boolean).map((word) => size(word) > perLine ? cut(word, perLine - 1) + "…" : word);
  const out: string[] = [];
  for (const word of words) {
    const last = out.at(-1);
    if (last !== undefined && size(last) + 1 + size(word) <= perLine) out[out.length - 1] = `${last} ${word}`;
    else if (out.length < lines) out.push(word);
    else {
      let end = out[lines - 1];
      while (size(end) >= perLine && end.includes(" ")) end = end.slice(0, end.lastIndexOf(" "));
      out[lines - 1] = cut(end, perLine - 1).replace(/[\s.,;:!?·…–—-]+$/u, "") + "…";
      break;
    }
  }
  return out;
}

export async function shareVersion(card: Omit<ShareCard, "logo">, logoPath: string | null) {
  const { name, title, description, facts, color } = card;
  return (await sha256(JSON.stringify({ v: 1, name, title, description, facts, color, logoPath }))).slice(0, 16);
}

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => entities[c]);
const base64 = (bytes: Uint8Array) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const line = (y: number, px: number, weight: number, text: string, extra = "") =>
  `<text x="80" y="${y}" font-size="${px}" font-weight="${weight}"${extra}>${escape(text)}</text>`;

export function shareSvg(card: ShareCard) {
  const title = shareLines(card.title, 26, 3), description = shareLines(card.description, 60, 1);
  const parts = [card.logo
    ? `<image x="80" y="72" width="240" height="64" preserveAspectRatio="xMinYMid meet" href="data:${card.logo.type};base64,${base64(card.logo.bytes)}"/>`
    // Sem logo branca, o nome em uma linha; 40 caracteres em SemiBold 36 px cabem na largura, mesmo em caixa alta.
    : shareLines(card.name, 40, 1).map((name) => line(117, 36, 600, name)).join("")];
  title.forEach((text, i) => parts.push(line(250 + 78 * i, 64, 600, text)));
  if (description.length) parts.push(line(250 + 78 * Math.max(title.length - 1, 0) + 64, 30, 400, description[0]));
  if (card.facts.length) parts.push(line(556, 28, 400, card.facts.join("  ·  "), ' xml:space="preserve"'));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="${escape(card.color)}"/><g font-family="Inter" fill="#ffffff">${parts.join("")}</g></svg>`;
}

let fonts: { href: string; files: Promise<Uint8Array[]> } | undefined;
export function shareFonts(d: Dependencies, base: URL) {
  if (fonts?.href === base.href) return fonts.files;
  const entry = {
    href: base.href,
    files: Promise.all(["Inter-Regular", "Inter-SemiBold"].map(async (name) => {
      const response = await d.fetch(new URL(`/brand/${name}.ttf`, base), { redirect: "error", signal: AbortSignal.timeout(10_000) });
      const bytes = new Uint8Array(await response.arrayBuffer());
      // O app responde 200 com o index.html para arquivo ausente; sem fonte, o PNG sairia sem texto e ficaria guardado.
      if (!response.ok || bytes[0] !== 0 || bytes[1] !== 1 || bytes[2] !== 0 || bytes[3] !== 0) throw unavailable();
      return bytes;
    // A falha sai do cache para o próximo pedido tentar de novo.
    })).catch(() => { if (fonts === entry) fonts = undefined; throw unavailable(); }),
  };
  fonts = entry;
  return entry.files;
}

export async function renderShare(card: ShareCard, fontBuffers: Uint8Array[]) {
  const { Resvg } = await import("npm:@cf-wasm/resvg@0.4.0/node");
  const renderer = await Resvg.async(shareSvg(card), { fitTo: { mode: "width", value: 1200 }, font: { fontBuffers, loadSystemFonts: false, defaultFontFamily: "Inter" } });
  try {
    const rendered = renderer.render();
    try { return rendered.asPng(); } finally { rendered.free(); }
  } finally { renderer.free(); }
}

const logoPath = /^logo\/dark-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(svg|png)$/;
/** Logo branca da marca. WebP fica de fora (o desenho não lê WebP); sem logo, com falha ou acima dos limites, a imagem usa o nome. */
export async function shareLogo(admin: SupabaseClient, path: string | null): Promise<ShareCard["logo"]> {
  const match = path?.match(logoPath);
  if (!path || !match) return null;
  const { data, error } = await admin.storage.from(bucket).download(path);
  if (error || !data) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (match[1] === "png") {
    // O resvg decodifica o PNG inteiro e a logo sai em 240 × 64: acima de 2048 × 512 px só gasta memória do worker, que também serve o HTML.
    const size = matchesSignature("image/png", bytes) ? imageSize("image/png", bytes) : null;
    return size && size.width * size.height <= 1_048_576 ? { type: "image/png", bytes } : null;
  }
  // Os mesmos limites do envio (nós, custo, camadas, tamanho e o desenho de conferência), também para SVG que chegou ao bucket por outro caminho.
  try { return { type: "image/svg+xml", bytes: new TextEncoder().encode((await normalizeBrandSvg(bytes, "dark")).svg) }; }
  catch { return null; }
}

/** `key` é `catalogo`, `prateleira` ou `curso-<slug>`; a versão vem de shareVersion, então o mesmo nome guarda sempre o mesmo conteúdo. */
export async function shareImage(d: Dependencies, admin: SupabaseClient, key: string, version: string, card: Omit<ShareCard, "logo">, logoPath: string | null, base: URL) {
  const storage = admin.storage.from(bucket), path = `share/${key}-${version}.png`;
  const stored = await storage.download(path);
  if (!stored.error && stored.data) return new Uint8Array(await stored.data.arrayBuffer());
  const [logo, fontBuffers] = await Promise.all([shareLogo(admin, logoPath), shareFonts(d, base)]);
  const png = await renderShare({ ...card, logo }, fontBuffers);
  const sent = await storage.upload(path, png, { contentType: "image/png", cacheControl: "31536000", upsert: false });
  // Dois pedidos podem gerar ao mesmo tempo; o conteúdo é o mesmo, então o 409 do segundo não importa.
  if (sent.error && (sent.error as { statusCode?: string }).statusCode !== "409") throw unavailable();
  // shortcut: renomear o curso troca a chave e deixa a imagem da chave antiga no bucket; limpar por prefixo se o bucket crescer.
  const { data: listed } = await storage.list("share", { search: `${key}-` });
  const old = (listed ?? []).map((item) => item.name).filter((name) => name !== `${key}-${version}.png` && name.startsWith(`${key}-`) && /^[0-9a-f]{16}\.png$/.test(name.slice(key.length + 1)));
  if (old.length) await storage.remove(old.map((name) => `share/${name}`));
  return png;
}
