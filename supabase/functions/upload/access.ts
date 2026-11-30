import { rpc } from "../_shared/client.ts";
import { HttpError } from "../_shared/http.ts";
import { formats, imageSize, matchesSignature } from "../_shared/files.ts";
import { checkBrandFile, requireAdmin, type Actor } from "./brand.ts";
import { normalizeBrandSvg } from "./svg.ts";

const bucket = "icarus-brand";
const failed = () => new HttpError(503, "UPLOAD_FAILED", "Envio não confirmado. Tente novamente.");
const own = /^access\/(logo|background)-/;

/** A tela de acesso inteira numa requisição: aqui só o formato do multipart e dos arquivos; o resto o banco confere no commit. */
export async function saveAccessScreen(a: Actor, form: FormData) {
  requireAdmin(a);
  const raw = form.get("settings"), logo = form.get("logo"), background = form.get("background");
  let settings: Record<string, unknown> | null = null;
  try { settings = JSON.parse(typeof raw === "string" && raw.length <= 4096 ? raw : ""); } catch { /* recusado abaixo */ }
  if (!settings || typeof settings !== "object" || Array.isArray(settings) || (background !== null && settings.background !== "image")) {
    throw new HttpError(422, "INVALID_INPUT", "Personalização da tela de acesso inválida.");
  }
  const files: { key: string; variant: string; prefix: string; file: File; type: string; svg: boolean }[] = [];
  let ratio: number | null = null;
  if (logo !== null) {
    const checked = await checkBrandFile("light", logo);
    ratio = checked.ratio ?? null;
    files.push({ key: "logo_path", variant: "access_logo", prefix: "access/logo-", file: logo as File, type: checked.type, svg: checked.svg });
  }
  if (background !== null) {
    const extension = background instanceof File ? background.name.split(".").pop()!.toLowerCase() : "";
    const format = ["png", "jpg", "jpeg", "webp"].includes(extension) ? formats[extension] : undefined;
    if (!(background instanceof File) || !format || background.type !== format.mime || background.size < 1 || background.size > 512000) {
      throw new HttpError(422, "INVALID_FILE", "A imagem do plano de fundo precisa ser PNG, JPG ou WebP de até 500 KB.");
    }
    const bytes = new Uint8Array(await background.arrayBuffer());
    const size = matchesSignature(format.mime, bytes) ? imageSize(format.mime, bytes) : null;
    if (!size?.width || !size.height) throw new HttpError(422, "INVALID_FILE", "O conteúdo não corresponde ao tipo informado.");
    // O teto da logo: a tela de acesso decodifica a imagem inteira no aparelho de quem entra, e 500 KB comprimidos cabem numa enorme.
    if (size.width > 4096 || size.height > 4096) throw new HttpError(422, "INVALID_FILE", "A imagem do plano de fundo precisa ter no máximo 4096 px de cada lado.");
    files.push({ key: "background_path", variant: "access_background", prefix: "access/background-", file: background, type: format.mime, svg: false });
  }
  const sent: string[] = [];
  let saved: { access_screen?: Record<string, unknown>; previous?: unknown } | null;
  try {
    for (const item of files) {
      const path = await rpc(a.admin, "app_brand_asset_begin", { p_actor_id: a.userInfo.id, p_variant: item.variant, p_content_type: item.type });
      if (typeof path !== "string" || !path.startsWith(item.prefix) || path.includes("..")) throw failed();
      let body: Blob = item.file;
      if (item.svg) {
        const cleaned = await normalizeBrandSvg(new Uint8Array(await item.file.arrayBuffer()), "light");
        ratio = cleaned.ratio;
        body = new Blob([cleaned.svg], { type: item.type });
      }
      // Entra na lista antes do envio: um envio que falha sem resposta clara pode ter gravado o arquivo.
      sent.push(path);
      const stored = await a.admin.storage.from(bucket).upload(path, body, { contentType: item.type, cacheControl: "31536000", upsert: false });
      if (stored.error) throw failed();
      settings[item.key] = path;
    }
    // Direto, e não pelo rpc compartilhado, para repassar a frase de cada recusa do banco ao painel.
    const { data, error } = await a.admin.rpc("app_access_screen_commit", { p_actor_id: a.userInfo.id, p_screen: settings, p_logo_ratio: ratio });
    if (error) throw error.code === "P0001" ? new HttpError(422, "REQUEST_REJECTED", error.message) : failed();
    saved = data;
  } catch (error) {
    if (sent.length) await a.admin.storage.from(bucket).remove(sent).catch(() => undefined);
    throw error;
  }
  const screen = saved?.access_screen;
  // Os anteriores só saem depois de o banco apontar para os novos; um novo que o banco não gravou também sai.
  const unused = [...(Array.isArray(saved?.previous) ? saved.previous : []).filter((path) => typeof path === "string" && own.test(path)),
    ...sent.filter((path) => screen && path !== screen.logo_path && path !== screen.background_path)];
  if (unused.length) await a.admin.storage.from(bucket).remove(unused).catch(() => undefined);
  return { access_screen: screen };
}
