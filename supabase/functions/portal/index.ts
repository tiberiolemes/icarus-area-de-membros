import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { clients, defaults, type Dependencies } from "../_shared/client.ts";
import { appOrigin, HttpError, type Env } from "../_shared/http.ts";
import { catalogPage, coursePage, injectPage, lessonPage, robotsTxt, shelfPage, sitemapXml, type CatalogArgs, type PortalCard, type PortalCatalog, type PortalContext, type PortalCourse, type PortalLesson, type PortalPage, type PortalShelf, type PortalSitemap } from "./html.ts";
import { shareFacts, shareImage, shareVersion, type ShareCard } from "./share.ts";

const slug = "[a-z0-9]+(?:-[a-z0-9]+)*", uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", version = "[0-9a-f]{16}";
const route = (pattern: string) => new RegExp(`^${pattern}$`);
const routes = {
  course: route(`/cursos/(${slug})/?`),
  // O `~` pode chegar codificado (%7E) de quem normaliza o endereço.
  lesson: route(`/cursos/(${slug})/(${slug})/(?:~|%7[Ee])(${uuid})`),
  shelf: route("/prateleira/?"),
  cover: route(`/portal-arquivos/capa/(${slug})/(${uuid})`),
  catalogImage: route(`/portal-arquivos/imagem/catalogo/(${version})\\.png`),
  shelfImage: route(`/portal-arquivos/imagem/prateleira/(${version})\\.png`),
  courseImage: route(`/portal-arquivos/imagem/curso/(${slug})/(${version})\\.png`),
};
const coverTypes: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };
const immutable = "public, max-age=31536000, immutable";
const unavailable = () => new HttpError(503, "SERVICE_UNAVAILABLE", "Serviço indisponível. Tente novamente.");
const notFound = () => new HttpError(404, "NOT_FOUND", "Página não encontrada.");

/** Caminho público: o Supabase entrega `/portal/...` (ou `/functions/v1/portal/...`); a raiz vazia é o catálogo. */
export const publicPath = (url: URL) => url.pathname.replace(/^(?:\/functions\/v1)?\/portal(?=\/|$)/, "") || "/";

// Recusas das RPCs do portal (ruling 4: client.rpc direto e o texto da mensagem). Desligado vale o index.html de hoje.
class Refused extends Error { constructor(public off: boolean) { super(); } }
async function call<T>(client: SupabaseClient, name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(name, args);
  if (!error) return data as T;
  if (error.message === "Portal indisponível.") throw new Refused(true);
  if (["Curso indisponível.", "Aula indisponível.", "Prateleira indisponível."].includes(error.message)) throw new Refused(false);
  throw unavailable();
}

const shellUrl = (d: Dependencies) => d.env("PORTAL_SHELL_URL") || `${new URL(appOrigin(d.env)).origin}/index.html`;
const robotsMarker = /<meta name="robots" content="noindex,nofollow"\s*\/?>/;
let shellCache: { url: string; etag: string; html: string } | undefined;
// Marca o pedido do shell: se a origem do index.html apontar de volta para esta Edge, ela responde 503 na hora, sem laço.
const shellHeader = "X-Icarus-Portal-Shell";
/** index.html publicado, sem seguir redirecionamento: fora do ar, redirecionado ou sem os marcadores, 503 e o Caddy serve o estático. */
export async function loadShell(d: Dependencies, signal?: AbortSignal): Promise<string> {
  const url = shellUrl(d), cached = shellCache?.url === url ? shellCache : undefined;
  let response: Response;
  try {
    const timeout = AbortSignal.timeout(5_000);
    response = await d.fetch(url, { redirect: "manual", signal: signal ? AbortSignal.any([timeout, signal]) : timeout, headers: { [shellHeader]: "1", ...cached ? { "If-None-Match": cached.etag } : {} } });
  } catch { throw unavailable(); }
  if (cached && response.status === 304) return cached.html;
  if (response.status !== 200) { await response.body?.cancel(); throw unavailable(); }
  const html = await response.text().catch(() => "");
  if (!html.includes('<div id="root"></div>') || !robotsMarker.test(html)) throw unavailable();
  const etag = response.headers.get("etag");
  shellCache = etag ? { url, etag, html } : undefined;
  return html;
}

const lightLogo = new RegExp(`^logo/light-${uuid}\\.(png|webp|svg)$`);
// Gêmeo do caminho da prévia em assetPath de src/brand.tsx.
const shelfPreview = /^shelf\/[0-9a-f]{16}-[0-9a-f]{8}\.(png|jpg|webp|gif)$/;
/** URL pública de um arquivo do bucket de marca (a logo clara ou a prévia da Prateleira), só pela origem pública do Supabase
 * (https, ou loopback no modo local). */
function brandUrl(get: Env, path: unknown, format = lightLogo) {
  if (typeof path !== "string" || !format.test(path)) return null;
  try {
    const base = new URL(get("SUPABASE_PUBLIC_URL") || get("ICARUS_PUBLIC_SUPABASE_URL") || get("SUPABASE_URL") || "");
    const loopback = get("ICARUS_MODE") === "local" && ["127.0.0.1", "localhost"].includes(base.hostname) && base.protocol === "http:";
    return base.protocol === "https:" || loopback ? `${base.origin}/storage/v1/object/public/icarus-brand/${path}` : null;
  } catch { return null; }
}

type Share = { card: Omit<ShareCard, "logo">; version: string };
async function share(ctx: PortalContext, title: string, description: string, facts: string[]): Promise<Share> {
  const card = { name: ctx.name, title, description, facts, color: ctx.brand_color ?? "#000000" };
  return { card, version: await shareVersion(card, ctx.logo_dark ?? null) };
}
// O cartão do catálogo usa o total sem busca (ruling 14); o summary do curso já vem em texto puro de app_private.plain_text.
const catalogShare = (ctx: PortalContext, data: PortalCatalog) => share(ctx, data.title, data.subtitle ?? "", shareFacts({ course_count: data.total }));
const courseShare = (ctx: PortalContext, course: PortalCard) => share(ctx, course.title, course.summary ?? "", shareFacts(course));
const shelfShare = (ctx: PortalContext, data: PortalShelf) => share(ctx, data.name, data.intro ?? "", shareFacts({ item_count: data.items.length }));
const imagePath = (key: string) => key === "catalogo" || key === "prateleira" ? `/portal-arquivos/imagem/${key}/` : `/portal-arquivos/imagem/curso/${key.slice(6)}/`;

async function shareResponse(d: Dependencies, admin: SupabaseClient, origin: string, key: string, current: Share, requested: string, logoPath: string | null) {
  if (current.version !== requested) return new Response(null, { status: 302, headers: { Location: `${origin}${imagePath(key)}${current.version}.png`, "Cache-Control": "no-cache" } });
  // A versão é sempre a calculada aqui, nunca a do endereço; os dois formatos ainda são conferidos antes do Storage.
  if (!/^(catalogo|prateleira|curso-[a-z0-9-]+)$/.test(key) || !/^[0-9a-f]{16}$/.test(current.version)) throw unavailable();
  const png = await shareImage(d, admin, key, current.version, current.card, logoPath, new URL(shellUrl(d)));
  return new Response(png as Uint8Array<ArrayBuffer>, { headers: { "Content-Type": "image/png", "Cache-Control": immutable } });
}

const html = (body: string, status: number) => new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" } });
const text = (body: string, type: string) => new Response(body, { headers: { "Content-Type": type, "Cache-Control": "no-cache" } });
/** Página pública: o index.html com a página montada; desligado, o index.html sem alteração; curso ou aula indisponível, ele com 404. */
async function page(d: Dependencies, signal: AbortSignal, build: () => Promise<PortalPage | Response>) {
  const [shell, result] = await Promise.allSettled([loadShell(d, signal), build()]);
  if (result.status === "fulfilled" && result.value instanceof Response) return result.value;
  if (shell.status === "rejected") throw shell.reason;
  if (result.status === "rejected") {
    if (result.reason instanceof Refused) return html(shell.value, result.reason.off ? 200 : 404);
    throw result.reason;
  }
  return html(injectPage(shell.value, result.value as PortalPage), (result.value as PortalPage).status);
}
/** Arquivos do portal: desligado, curso escondido ou despublicado é 404. */
async function file<T>(work: Promise<T>) {
  try { return await work; } catch (e) { throw e instanceof Refused ? notFound() : e; }
}

function catalogArgs(params: URLSearchParams): CatalogArgs {
  // Os mesmos padrões do catálogo React: busca até 200, ordem conhecida e página de 1 a 100.000.
  const page = Number(params.get("page") || 1), sort = params.get("ordem") ?? "";
  return {
    p_query: [...params.get("q") ?? ""].slice(0, 200).join(""),
    p_page: Number.isSafeInteger(page) ? Math.min(100000, Math.max(1, page)) : 1,
    p_sort: ["recent", "title", "duration"].includes(sort) ? sort : "recent",
  };
}

async function respond(d: Dependencies, req: Request): Promise<Response> {
  const url = new URL(req.url), path = publicPath(url), origin = new URL(appOrigin(d.env)).origin, c = clients(d);
  const context = () => call<PortalContext>(c.user, "app_public_context");
  let m: RegExpMatchArray | null;
  if (path === "/sitemap.xml" || path === "/robots.txt") {
    const data = await file(call<PortalSitemap>(c.user, "app_portal_sitemap"));
    return path === "/robots.txt" ? text(robotsTxt(origin), "text/plain; charset=utf-8") : text(sitemapXml(origin, data), "application/xml; charset=utf-8");
  }
  if ((m = path.match(routes.cover))) {
    const { data, error } = await c.admin.rpc("app_portal_cover", { p_slug: m[1], p_upload_id: m[2] });
    if (error) throw unavailable();
    const type = typeof data === "string" ? coverTypes[data.match(/\.([a-z]+)$/)?.[1] ?? ""] : undefined;
    if (!type) throw notFound();
    const stored = await c.admin.storage.from("icarus-private").download(data);
    if (stored.error || !stored.data) throw unavailable();
    return new Response(await stored.data.arrayBuffer(), { headers: { "Content-Type": type, "Cache-Control": immutable } });
  }
  if ((m = path.match(routes.catalogImage))) {
    const [ctx, data] = await file(Promise.all([context(), call<PortalCatalog>(c.user, "app_portal_catalog")]));
    return shareResponse(d, c.admin, origin, "catalogo", await catalogShare(ctx, data), m[1], ctx.logo_dark ?? null);
  }
  if ((m = path.match(routes.shelfImage))) {
    const [ctx, data] = await file(Promise.all([context(), call<PortalShelf>(c.user, "app_portal_shelf")]));
    return shareResponse(d, c.admin, origin, "prateleira", await shelfShare(ctx, data), m[1], ctx.logo_dark ?? null);
  }
  if ((m = path.match(routes.courseImage))) {
    const [ctx, data] = await file(Promise.all([context(), call<PortalCourse>(c.user, "app_portal_course", { p_slug: m[1] })]));
    return shareResponse(d, c.admin, origin, `curso-${m[1]}`, await courseShare(ctx, data.course), m[2], ctx.logo_dark ?? null);
  }
  if (path === "/") return page(d, req.signal, async () => {
    const args = catalogArgs(url.searchParams);
    const [ctx, data, all] = await Promise.all([context(), call<PortalCatalog>(c.user, "app_portal_catalog", args), args.p_query ? call<PortalCatalog>(c.user, "app_portal_catalog") : null]);
    const image = await catalogShare(ctx, all ?? data);
    return catalogPage(ctx, data, origin, `${origin}${imagePath("catalogo")}${image.version}.png`, args, brandUrl(d.env, ctx.logo_light));
  });
  // Busca e filtros ficam no endereço e são da página React: com consulta, fora do índice, com o mesmo canônico.
  if (routes.shelf.test(path)) return page(d, req.signal, async () => {
    const [ctx, data] = await Promise.all([context(), call<PortalShelf>(c.user, "app_portal_shelf")]);
    const image = await shelfShare(ctx, data);
    return shelfPage(ctx, data, origin, `${origin}${imagePath("prateleira")}${image.version}.png`, brandUrl(d.env, ctx.logo_light), !url.search,
      (path) => brandUrl(d.env, path, shelfPreview));
  });
  if ((m = path.match(routes.course))) {
    const courseSlug = m[1];
    return page(d, req.signal, async () => {
      const [ctx, data] = await Promise.all([context(), call<PortalCourse>(c.user, "app_portal_course", { p_slug: courseSlug })]);
      const image = await courseShare(ctx, data.course);
      return coursePage(ctx, data, origin, `${origin}${imagePath(`curso-${data.course.slug}`)}${image.version}.png`, brandUrl(d.env, ctx.logo_light));
    });
  }
  if ((m = path.match(routes.lesson))) {
    const [, courseSlug, moduleSlug, id] = m;
    return page(d, req.signal, async () => {
      const [ctx, data] = await Promise.all([context(), call<PortalLesson>(c.user, "app_portal_lesson", { p_id: id })]);
      const canonical = `${origin}/cursos/${data.course.slug}/${data.module.slug}/~${data.lesson.id}`;
      if (data.course.slug !== courseSlug || data.module.slug !== moduleSlug) return new Response(null, { status: 301, headers: { Location: canonical, "Cache-Control": "no-cache" } });
      // A imagem da aula é a do curso: o mesmo cartão e a mesma versão.
      const course = await call<PortalCourse>(c.user, "app_portal_course", { p_slug: data.course.slug });
      const image = await courseShare(ctx, course.course);
      return lessonPage(ctx, data, origin, `${origin}${imagePath(`curso-${data.course.slug}`)}${image.version}.png`, brandUrl(d.env, ctx.logo_light));
    });
  }
  return html(await loadShell(d, req.signal), 404);
}

export function createHandler(d: Dependencies = defaults) {
  return async (req: Request): Promise<Response> => {
    if (req.headers.has(shellHeader)) return new Response("Shell do portal indisponível.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Método não permitido.", { status: 405, headers: { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" } });
    let res: Response;
    try { res = await respond(d, req); }
    catch (error) {
      const e = error instanceof HttpError ? error : unavailable();
      res = new Response(e.message, { status: e.status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (req.method !== "HEAD") return res;
    await res.body?.cancel();
    return new Response(null, { status: res.status, headers: res.headers });
  };
}
export const handler = createHandler();
if (import.meta.main) Deno.serve(handler);
