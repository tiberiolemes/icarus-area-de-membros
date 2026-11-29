import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
const viewer = vi.hoisted(() => ({ role: "member" }));
vi.mock("./auth", async (original) => ({
  ...await original<typeof import("./auth")>(),
  useBootstrap: () => ({ data: { profile: { role: viewer.role }, plans: [], settings: {} } }),
}));
import { cache } from "./api";
import type { Course, UnlockPlan } from "./api";
import { CoursePage } from "./pages/learning";

const course = (fields: Partial<Course> = {}): Course => ({
  id: "c1", slug: "curso", title: "Curso de teste", description: "<p>Descrição</p>",
  cover_url: null, status: "published", access_mode: "plans", plan_ids: ["p1", "p2"],
  certificate_enabled: false, required_lessons: 1, completed_required_lessons: 0, total_lessons: 1,
  completed_lessons: 0, progress_percent: 0, duration_seconds: 600,
  can_access: false, rating: null, unlock_plans: [], ...fields,
});
const avulso: UnlockPlan = { id: "p1", slug: "curso-avulso", name: "Curso avulso", price_cents: 19700, access_months: 12, interest_free: true };
const completo: UnlockPlan = { id: "p2", slug: "pacote-completo", name: "Pacote completo", price_cents: 58800, access_months: 6, interest_free: false };
const lesson = { id: "l1", slug: "aula", title: "Primeira aula", duration_seconds: 600, type: "text", order_index: 0, can_access: false, completed: false };
const module = (fields = {}) => ({ id: "m1", slug: "modulo", title: "Módulo pago", order_index: 0, can_access: false, unlock_plans: [] as UnlockPlan[],
  sections: [{ id: "s1", title: "Seção", order_index: 0, is_bonus: false, lessons: [lesson] }], ...fields });
const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });

function mount(url: string, detail: { course: Course; modules: ReturnType<typeof module>[] }) {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const name = String(input).split("/rpc/")[1];
    return json(name === "app_course" ? detail : []);
  }));
  render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/app/cursos/:curso" element={<CoursePage />} />
      <Route path="/app/cursos/:curso/:modulo" element={<CoursePage />} />
    </Routes>
  </MemoryRouter></QueryClientProvider>);
}
beforeEach(() => { cache.clear(); vi.stubGlobal("scrollTo", vi.fn()); });
afterEach(() => { cleanup(); cache.clear(); vi.unstubAllGlobals(); viewer.role = "member"; });

it("com um plano, o curso bloqueado mostra o preço e Comprar este curso, que leva ao checkout do plano", async () => {
  mount("/app/cursos/curso", { course: course({ unlock_plans: [avulso] }), modules: [module()] });
  const buy = await screen.findByRole("link", { name: "Comprar este curso" });
  expect(buy).toHaveAttribute("href", "/checkout?plano=curso-avulso");
  const offer = buy.closest("article")!;
  expect(offer).toHaveTextContent("Curso avulso");
  expect(offer).toHaveTextContent("12x de R$ 16,42 sem juros");
  expect(offer).toHaveTextContent("ou R$ 197,00 à vista");
  expect(screen.getByText("Conteúdo com acesso restrito")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Ver planos disponíveis" })).toBeNull();
});

it("com vários planos, mostra um item por plano na ordem do servidor, cada um com Comprar", async () => {
  mount("/app/cursos/curso", { course: course({ unlock_plans: [avulso, completo] }), modules: [module()] });
  const links = await screen.findAllByRole("link", { name: /^Comprar / });
  expect(links.map((link) => link.textContent)).toEqual(["Comprar", "Comprar"]);
  expect(links.map((link) => link.getAttribute("aria-label"))).toEqual(["Comprar Curso avulso", "Comprar Pacote completo"]);
  expect(links.map((link) => link.getAttribute("href"))).toEqual(["/checkout?plano=curso-avulso", "/checkout?plano=pacote-completo"]);
  expect(within(links[1].closest("article")!).getByText(/em até 12x de/)).toHaveTextContent("em até 12x de R$ 49,00 no cartão");
  expect(screen.queryByRole("link", { name: "Comprar este curso" })).toBeNull();
});

it("sem plano ativo que libere o curso, fica o aviso de hoje sem botão de compra", async () => {
  mount("/app/cursos/curso", { course: course(), modules: [module()] });
  expect(await screen.findByRole("link", { name: "Ver planos disponíveis" })).toHaveAttribute("href", "/app/configuracoes?aba=assinatura");
  expect(screen.queryByRole("link", { name: /Comprar/ })).toBeNull();
});

it("curso por assinatura continua com Ver planos disponíveis", async () => {
  mount("/app/cursos/curso", { course: course({ access_mode: "subscribers", plan_ids: [] }), modules: [module()] });
  expect(await screen.findByRole("link", { name: "Ver planos disponíveis" })).toBeVisible();
  expect(screen.queryByRole("link", { name: /Comprar/ })).toBeNull();
});

it("o módulo com planos próprios mostra Comprar este módulo", async () => {
  mount("/app/cursos/curso/modulo", { course: course({ access_mode: "members", can_access: true }), modules: [module({ unlock_plans: [avulso] })] });
  expect(await screen.findByRole("link", { name: "Comprar este módulo" })).toHaveAttribute("href", "/checkout?plano=curso-avulso");
  expect(screen.queryByRole("link", { name: "Comprar este curso" })).toBeNull();
});

it("o módulo bloqueado sem plano para comprar mostra o aviso de hoje, e o módulo liberado não mostra aviso", async () => {
  mount("/app/cursos/curso/modulo", { course: course({ access_mode: "members", can_access: true }), modules: [module()] });
  expect(await screen.findByRole("link", { name: "Ver planos disponíveis" })).toBeVisible();
  cleanup();
  cache.clear();
  mount("/app/cursos/curso/modulo", { course: course({ access_mode: "members", can_access: true }), modules: [module({ can_access: true })] });
  await screen.findByRole("heading", { name: "Módulo pago" });
  expect(screen.queryByText("Conteúdo com acesso restrito")).toBeNull();
});

it("admin na página de um módulo com planos próprios abre as aulas e não vê aviso de acesso restrito", async () => {
  viewer.role = "admin";
  // Como app_course depois da 202611290006: a equipe abre o módulo, como abre as aulas, e não recebe planos.
  const open = { ...lesson, can_access: true };
  mount("/app/cursos/curso/modulo", { course: course({ access_mode: "members", can_access: true }),
    modules: [module({ can_access: true, sections: [{ id: "s1", title: "Seção", order_index: 0, is_bonus: false, lessons: [open] }] })] });
  expect(await screen.findByRole("heading", { name: "Módulo pago" })).toBeVisible();
  expect(screen.queryByText("Conteúdo com acesso restrito")).toBeNull();
  expect(screen.queryByRole("link", { name: "Ver planos disponíveis" })).toBeNull();
  expect(screen.queryByRole("link", { name: /Comprar/ })).toBeNull();
  expect(screen.queryByLabelText("Acesso restrito")).toBeNull();
});
