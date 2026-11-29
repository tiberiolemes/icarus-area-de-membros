import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
import { cache } from "./api";
import type { Course } from "./api";
import { Catalog, CoursePage } from "./pages/learning";

const course = (id: string, fields: Partial<Course> = {}): Course => ({
  id, slug: id, title: `Curso ${id}`, description: "<p>Descrição do curso</p>",
  cover_url: null, status: "published", access_mode: "members", plan_ids: [],
  certificate_enabled: false, required_lessons: 1, completed_required_lessons: 0, total_lessons: 1,
  completed_lessons: 0, progress_percent: 0, duration_seconds: 600,
  can_access: true, rating: null, ...fields,
});
const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
const lesson = { id: "l1", title: "Primeira aula", duration_seconds: 600, can_access: true, completed: false };
const modules = [{ id: "m1", slug: "modulo", title: "Módulo", can_access: true, sections: [{ id: "s1", title: "Seção", lessons: [lesson] }] }];
const testimonials = [
  { stars: 5, comment: "Curso direto ao ponto.\nRecomendo.", name: "Ana S." },
  { stars: 4, comment: "Bons exemplos.", name: "Bruno" },
];

function stubRpc(routes: Record<string, unknown>) {
  const calls: { name: string; args: unknown }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const name = String(input).split("/rpc/")[1];
    calls.push({ name, args: JSON.parse(String(init?.body)) });
    return json(routes[name]);
  }));
  return calls;
}
function mountCourse(url: string) {
  return render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/app/cursos/:curso" element={<CoursePage />} />
      <Route path="/app/cursos/:curso/:modulo" element={<CoursePage />} />
    </Routes>
  </MemoryRouter></QueryClientProvider>);
}
beforeEach(() => { cache.clear(); vi.stubGlobal("scrollTo", vi.fn()); });
afterEach(() => { cleanup(); cache.clear(); vi.unstubAllGlobals(); });

describe("Média e depoimentos do curso", () => {
  it("cartão mostra a média com estrela decorativa e texto acessível, e o cartão sem média não mostra nada", async () => {
    const card = (id: string, rating: Course["rating"]) => ({ ...course(id, { rating }), state: "available", module_count: 1, target: null, has_cover: false });
    stubRpc({ app_catalog_showcase: { items: [card("avaliado", { average: 4.8, count: 23 }), card("redondo", { average: 4, count: 1234 }), card("novo", null)],
      total: 3, page: 1, page_size: 20, resume: null, counts: { all: 3, ongoing: 0, completed: 0, restricted: 0 } } });
    render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={["/app/cursos"]}><Catalog /></MemoryRouter></QueryClientProvider>);
    const [rated, round, unrated] = await screen.findAllByRole("article");
    const visible = within(rated).getByText("4,8 · 23 avaliações");
    expect(visible.closest("[aria-hidden='true']")).not.toBeNull();
    expect(visible.querySelector("svg")).not.toBeNull();
    expect(within(rated).getByText("Nota 4,8 de 5, 23 avaliações")).toHaveClass("sr-only");
    expect(within(round).getByText("4,0 · 1.234 avaliações")).toBeInTheDocument();
    expect(within(round).getByText("Nota 4,0 de 5, 1.234 avaliações")).toBeInTheDocument();
    expect(within(unrated).queryByText(/avaliaç/)).toBeNull();
  });

  it("página do curso mostra a média e a seção de depoimentos com estrelas, comentário e nome", async () => {
    const calls = stubRpc({ app_course: { course: course("curso-bom", { rating: { average: 4.5, count: 6 } }), modules }, app_course_testimonials: testimonials });
    mountCourse("/app/cursos/curso-bom");
    await screen.findByRole("heading", { name: "Curso curso-bom", level: 1 });
    expect(screen.getByText("4,5 · 6 avaliações")).toBeInTheDocument();
    expect(screen.getByText("Nota 4,5 de 5, 6 avaliações")).toHaveClass("sr-only");
    const section = await screen.findByRole("region", { name: "O que dizem os alunos" });
    expect(calls).toContainEqual({ name: "app_course_testimonials", args: { p_course_id: "curso-bom" } });
    const items = within(section).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByRole("img", { name: "Nota 5 de 5" })).toBeInTheDocument();
    expect(within(items[0]).getByText(/Curso direto ao ponto/)).toHaveTextContent("Curso direto ao ponto. Recomendo.", { normalizeWhitespace: true });
    expect(within(items[0]).getByText("Ana S.")).toBeInTheDocument();
    expect(within(items[1]).getByRole("img", { name: "Nota 4 de 5" })).toBeInTheDocument();
    expect(within(items[1]).getByText("Bruno")).toBeInTheDocument();
  });

  it("sem depoimento e sem média, a página do curso não mostra a seção nem a nota", async () => {
    const calls = stubRpc({ app_course: { course: course("curso-novo"), modules }, app_course_testimonials: [] });
    mountCourse("/app/cursos/curso-novo");
    await screen.findByRole("heading", { name: "Curso curso-novo", level: 1 });
    await waitFor(() => expect(calls.map(({ name }) => name)).toContain("app_course_testimonials"));
    expect(screen.queryByRole("region", { name: "O que dizem os alunos" })).toBeNull();
    expect(screen.queryByText(/avaliaç/)).toBeNull();
  });

  it("falha ao buscar depoimentos não mostra erro nem seção", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => String(input).endsWith("/rpc/app_course")
      ? json({ course: course("curso-falha"), modules })
      : new Response(JSON.stringify({ message: "Serviço indisponível" }), { status: 503, headers: { "Content-Type": "application/json" } })));
    mountCourse("/app/cursos/curso-falha");
    await screen.findByRole("heading", { name: "Curso curso-falha", level: 1 });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("region", { name: "O que dizem os alunos" })).toBeNull();
  });

  it("página do módulo não busca nem mostra depoimentos", async () => {
    const calls = stubRpc({ app_course: { course: course("curso-bom", { rating: { average: 4.5, count: 6 } }), modules }, app_course_testimonials: testimonials });
    mountCourse("/app/cursos/curso-bom/modulo");
    await screen.findByRole("heading", { name: "Módulo" });
    expect(calls.map(({ name }) => name)).toEqual(["app_course"]);
    expect(screen.queryByRole("region", { name: "O que dizem os alunos" })).toBeNull();
  });
});
