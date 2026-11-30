import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { actor, clients, defaults, rpc, throttle, type Dependencies } from "../_shared/client.ts";
import { endpoint, HttpError, json, limitKey, sha256, text, uuid } from "../_shared/http.ts";
import { bunnyConfig } from "../_shared/integrations.ts";
import { publicStorageUrl } from "../_shared/storage.ts";
// Recusas de app_portal_media que o visitante pode ler; qualquer outro erro do banco fica no texto genérico.
const previewRefusals = ["Portal indisponível.", "Aula indisponível.", "Arquivo não configurado ou upload pendente."];
// Prévia do portal sem conta. O limite por IP (cf-connecting-ip, como no checkout) e por instalação vem antes da mídia.
async function previewGate(req: Request, admin: SupabaseClient, id: string) {
  const ip = req.headers.get("cf-connecting-ip")?.trim() || null;
  await throttle(admin, "app_portal_media_throttle", { p_client_ip: ip && limitKey(ip) });
  const { data, error } = await admin.rpc("app_portal_media", { p_lesson_id: id });
  if (!error) return data;
  throw error.code === "P0001" && previewRefusals.includes(error.message) ? new HttpError(404, "FILE_UNAVAILABLE", error.message) : new HttpError(503, "SERVICE_UNAVAILABLE", "Serviço indisponível. Tente novamente.");
}
export const createHandler = (d: Dependencies = defaults) => endpoint(async (req) => {
  const body = await json(req);
  // Só a prévia do portal dispensa a sessão; os outros tipos conferem o ator antes de validar o pedido.
  const a = body.kind === "preview" ? null : (await actor(req, d))!;
  const kind = text(body.kind, 32);
  if (!["lesson", "material", "ticket-attachment", "post-image", "course-cover", "avatar", "feedback-screenshot", "preview"].includes(kind)) throw new HttpError(422, "INVALID_INPUT", "Tipo de arquivo inválido.");
  const id = uuid(body.id);
  const admin = a?.admin ?? clients(d).admin;
  const gate = !a ? await previewGate(req, admin, id)
    : kind === "feedback-screenshot"
    ? await rpc(admin, "app_feedback_screenshot_access", { p_actor_id: a.userInfo.id, p_id: id })
    : await rpc(admin, "app_media_access", { p_actor_id: a.userInfo.id, p_kind: kind, p_id: id });
  if (!gate?.can_access) throw new HttpError(403, "FORBIDDEN", "Acesso não permitido.");
  const expires = Math.floor(Date.now() / 1000) + 120;
  if (gate.video_id && gate.provider === "youtube") {
    if (!/^[A-Za-z0-9_-]{11}$/.test(gate.video_id)) throw new HttpError(503, "CONFIGURATION_REQUIRED", "Vídeo ainda não configurado.");
    return { url: `https://www.youtube-nocookie.com/embed/${gate.video_id}?rel=0&enablejsapi=1`, expires_at: new Date(expires * 1000).toISOString(), provider: "youtube" };
  }
  if (gate.video_id && gate.provider === "bunny") {
    const { playbackReady, fields } = await bunnyConfig(d, admin);
    if (!playbackReady || !/^[a-f0-9-]{36}$/i.test(gate.video_id)) throw new HttpError(503, "CONFIGURATION_REQUIRED", "Vídeo ainda não configurado.");
    const library = fields.library_id.value;
    const token = await sha256(fields.token_key.value! + gate.video_id + expires);
    return { url: `https://player.mediadelivery.net/embed/${library}/${gate.video_id}?token=${token}&expires=${expires}`, expires_at: new Date(expires * 1000).toISOString(), provider: "bunny" };
  }
  if (!gate.storage_path || gate.storage_path.includes("..") || gate.storage_path.startsWith("/")) throw new HttpError(503, "CONFIGURATION_REQUIRED", "Arquivo ainda não configurado.");
  const { data, error } = await admin.storage.from("icarus-private").createSignedUrl(gate.storage_path, 120);
  if (error || !data) throw new HttpError(404, "FILE_UNAVAILABLE", "Arquivo indisponível.");
  return { url: publicStorageUrl(data.signedUrl, d.env), expires_at: new Date(expires * 1000).toISOString(), provider: "supabase", ...(gate.focus ? { focus: gate.focus } : {}) };
}, d.env);
export const handler = createHandler();
if (import.meta.main) Deno.serve(handler);
