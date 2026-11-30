import { beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  sessionStorage.clear();
  vi.resetModules();
});

// Visitante sem sessão e admin da demonstração no mesmo estado salvo da sessão.
async function demo() {
  const { transport, url } = await import("../demo/transport");
  const { access_token } = await (await transport(url + "/auth/v1/token", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "admin@demo.icarus.test", password: "DemoAdmin123" }),
  })).json();
  const call = (token?: string) => async <T>(name: string, args: Record<string, unknown> = {}) => (await transport(url + "/rest/v1/rpc/" + name, {
    method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(args),
  })).json() as Promise<T>;
  const media = async (body: Record<string, unknown>) => (await transport(url + "/functions/v1/media", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
  return { visitor: call(), admin: call(access_token), media };
}
const lesson = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
type Card = Record<string, unknown> & { slug: string; cover_id: string | null };

it("na demonstração, o portal desligado recusa o visitante como o servidor", async () => {
  const { visitor } = await demo();
  for (const [name, args] of [["app_portal_catalog", {}], ["app_portal_course", { p_slug: "estrutura-cursos" }],
    ["app_portal_lesson", { p_id: lesson(300) }], ["app_portal_sitemap", {}]] as const)
    expect(await visitor(name, args)).toEqual({ message: "Portal indisponível.", code: "P0001" });
});

it("com o portal ligado, o visitante vê só os cursos públicos e as prévias, sem conteúdo de aula fechada", async () => {
  const { visitor, admin } = await demo();
  await admin("app_admin_save_portal", { p_enabled: true, p_title: "Escola fictícia" });
  await admin("app_admin_save", { p_entity: "courses", p_id: lesson(101), p_data: { portal_hidden: true } });

  const catalog = await visitor<{ items: Card[] } & Record<string, unknown>>("app_portal_catalog");
  expect(Object.keys(catalog).sort()).toEqual(["items", "page", "page_size", "subtitle", "title", "total"]);
  expect(catalog).toMatchObject({ title: "Escola fictícia", subtitle: "", total: 3, page: 1, page_size: 20 });
  expect(catalog.items.map(({ slug }) => slug)).toEqual(["estrutura-cursos", "comunicacao-no-trabalho", "design-system"]);
  expect(Object.keys(catalog.items[0]).sort())
    .toEqual(["cover_focus", "cover_id", "duration_seconds", "lesson_count", "module_count", "rating", "slug", "summary", "title"]);
  expect(catalog.items.every(({ cover_id }) => cover_id === null)).toBe(true);
  expect(catalog.items[0]).toMatchObject({ summary: "Organize aulas, materiais e entregas para criar uma experiência de aprendizagem clara.",
    module_count: 1, lesson_count: 3, rating: { average: 4.6, count: 5 } });
  expect(await visitor("app_portal_catalog", { p_sort: "progress" })).toEqual({ message: "Filtro de cursos inválido.", code: "P0001" });

  const course = await visitor<{ course: Record<string, unknown>; modules: { sections: { lessons: { id: string; preview: boolean }[] }[] }[]; testimonials: unknown[] }>(
    "app_portal_course", { p_slug: "estrutura-cursos" });
  for (const text of ['"body"', "storage_path", "video_id", "plan_ids"]) expect(JSON.stringify(course)).not.toContain(text);
  expect(course.modules[0].sections[0].lessons.map(({ id, preview }) => [id, preview]))
    .toEqual([[lesson(300), true], [lesson(301), false], [lesson(302), false]]);
  expect(course.testimonials).toHaveLength(2);
  expect((await visitor<{ course: { unlock_plans: { slug: string }[] } }>("app_portal_course", { p_slug: "design-system" })).course.unlock_plans
    .map(({ slug }) => slug)).toEqual(["design-system-demo"]);
  expect(await visitor("app_portal_course", { p_slug: "onboarding-equipes" })).toEqual({ message: "Curso indisponível.", code: "P0001" });

  expect(await visitor("app_portal_lesson", { p_id: lesson(301) })).toEqual({ message: "Aula indisponível.", code: "P0001" });
  expect(await visitor("app_portal_lesson", { p_id: lesson(300) })).toMatchObject({
    lesson: { id: lesson(300), type: "text", has_media: false }, course: { slug: "estrutura-cursos" }, module: { slug: "primeiros-passos" } });
  expect(await visitor("app_portal_sitemap")).toEqual({ courses: [
    { slug: "estrutura-cursos", previews: [{ module_slug: "primeiros-passos", id: lesson(300) }] },
    { slug: "comunicacao-no-trabalho", previews: [] }, { slug: "design-system", previews: [] }], shelf: false });
});

it("na demonstração, a mídia da prévia abre sem conta só com o portal ligado e com as recusas da Edge", async () => {
  const { admin, media } = await demo();
  expect(await media({ kind: "preview", id: lesson(300) })).toEqual({ message: "Portal indisponível.", code: "P0001" });
  await admin("app_admin_save_portal", { p_enabled: true, p_title: "Escola fictícia" });
  await admin("app_admin_save", { p_entity: "lessons", p_id: lesson(300), p_data: { type: "video", video_id: "dQw4w9WgXcQ" } });
  expect(await media({ kind: "preview", id: lesson(301) })).toEqual({ message: "Aula indisponível.", code: "P0001" });
  expect(await media({ kind: "preview", id: lesson(300) })).toMatchObject({
    url: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&enablejsapi=1", provider: "youtube" });
  expect(await media({ kind: "lesson", id: lesson(300) })).toEqual({ message: "Entre com uma conta da demonstração.", code: "PGRST301" });
});
