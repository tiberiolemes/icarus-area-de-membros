import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Course } from "./api";
import { Shell } from "./shell";
import { CoursePage } from "./pages/learning";

vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
const { profile, settings } = vi.hoisted(() => ({
  profile: { id: "aluno", full_name: "Pessoa Teste", plan_name: "Plano ativo", role: "member", theme: "light", gravatar_checked_at: "2026-11-01T00:00:00Z" },
  settings: { name: "Icarus", modules: {} as Record<string, boolean>, icon: undefined as string | undefined, portal_enabled: false },
}));
// O convite e a página do curso leem o papel do perfil já carregado.
vi.mock("./auth", async (original) => ({
  ...await original<typeof import("./auth")>(),
  useBootstrap: () => ({ data: { profile, settings, plans: [] }, refetch: vi.fn() }),
}));
vi.mock("./tour", () => ({ Tour: () => null }));
vi.mock("./update-notice", () => ({ UpdateNotice: () => null }));

const notice = "Seu comentário pode aparecer como depoimento na página do curso, com seu primeiro nome e a inicial do sobrenome.";
const publicNotice = "Seu comentário pode aparecer como depoimento na página do curso, aberta ao público, com seu primeiro nome e a inicial do sobrenome.";
const hint = "Toque nas estrelas para dar sua nota.";
const course30 = { kind: "course_30", target: "course", id: "curso-1", title: "Estratégia de cursos digitais", rating: null };
const lessonPath = "/app/cursos/curso/modulo/aula";

type Args = Record<string, unknown>;
let routes: Record<string, unknown> = {};
let calls: { name: string; args: Args }[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const named = (name: string) => calls.filter((call) => call.name === name);
// Dá tempo à consulta (sessão, fetch e resposta) antes de afirmar que nada apareceu.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

function Page() {
  const { pathname } = useLocation();
  return <><h1 tabIndex={-1}>{pathname}</h1><Link to={lessonPath}>Abrir aula</Link></>;
}
const toCourses = () => fireEvent.click(within(screen.getByRole("navigation", { name: "Área de membros" })).getByRole("link", { name: "Cursos" }));
async function toLesson() {
  fireEvent.click(screen.getByRole("link", { name: "Abrir aula" }));
  await screen.findByRole("heading", { level: 1, name: lessonPath });
}
function mountShell(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Routes>
    <Route element={<Shell />}><Route path="*" element={<Page />} /></Route>
  </Routes></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  Object.assign(profile, { role: "member", theme: "light" });
  settings.icon = undefined;
  settings.portal_enabled = false;
  routes = {};
  calls = [];
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const name = String(input).split("/rpc/")[1];
    const args = JSON.parse(String(init?.body ?? "{}"));
    calls.push({ name, args });
    const route = name === "app_notifications" ? { items: [], page: 1, page_size: 20, total: 0, unread_count: 0 } : routes[name];
    if (route instanceof Error) return json({ message: route.message, code: "P0001" }, 400);
    return json((typeof route === "function" ? await route(args) : route) ?? null);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("não aparece na aula e aparece na próxima tela, com cabeçalho escuro, marca, curso e legenda até escolher a nota", async () => {
  profile.id = "aluno-fora-da-aula";
  routes = { app_rating_prompt: course30 };
  mountShell("/app/cursos/curso/modulo/aula");
  await settle();
  expect(named("app_rating_prompt")).toEqual([]);
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(within(screen.getByRole("navigation", { name: "Área de membros" })).getByRole("link", { name: "Cursos" }));
  const dialog = await screen.findByRole("dialog", { name: "Como está sendo o curso?" });
  expect(named("app_rating_prompt")).toEqual([{ name: "app_rating_prompt", args: {} }]);
  expect(dialog).toHaveAccessibleDescription("Estratégia de cursos digitais. Leva 5 segundos e ajuda muito.");
  const head = within(dialog).getByText("Estratégia de cursos digitais").closest<HTMLElement>("[data-theme='dark']")!;
  expect(head).not.toBeNull();
  expect(within(head).getByRole("img", { name: "Icarus" })).toBeInTheDocument();
  await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));

  const submit = within(dialog).getByRole("button", { name: "Enviar avaliação" });
  expect(submit).toBeDisabled();
  expect(within(dialog).getByRole("button", { name: "Pular" })).toBeEnabled();
  expect(within(dialog).getByText(hint)).toBeVisible();
  expect(within(dialog).getByRole("textbox", { name: "Comentário (opcional)" })).toHaveAccessibleDescription(`0/2.000 caracteres. ${notice}`);
  fireEvent.click(within(dialog).getByRole("radio", { name: "4 estrelas" }));
  expect(within(dialog).queryByText(hint)).toBeNull();
  expect(submit).toBeEnabled();
});

it("com ícone cadastrado, o cabeçalho mostra o ícone da instalação num quadrado no lugar da logo", async () => {
  profile.id = "aluno-icone";
  settings.icon = "icon/0f8fad5b-d9cb-469f-a165-70867728950e.png";
  routes = { app_rating_prompt: course30 };
  mountShell("/app/cursos");
  const dialog = await screen.findByRole("dialog", { name: "Como está sendo o curso?" });
  const head = within(dialog).getByText("Estratégia de cursos digitais").closest<HTMLElement>("[data-theme='dark']")!;
  const icon = within(head).getByRole("img", { name: "Icarus" });
  expect(icon).toHaveAttribute("src", expect.stringContaining("/icarus-brand/icon/0f8fad5b-d9cb-469f-a165-70867728950e.png"));
  expect(icon.parentElement).toHaveClass("rating-invite-icon");
  expect(within(head).getAllByRole("img")).toHaveLength(1);
});

it("sem ícone cadastrado, o cabeçalho fica com a logo atual", async () => {
  profile.id = "aluno-sem-icone";
  routes = { app_rating_prompt: course30 };
  mountShell("/app/cursos");
  const dialog = await screen.findByRole("dialog", { name: "Como está sendo o curso?" });
  const head = within(dialog).getByText("Estratégia de cursos digitais").closest<HTMLElement>("[data-theme='dark']")!;
  expect(within(head).getByRole("img", { name: "Icarus" })).toHaveAttribute("src", expect.stringContaining("brand/icarus-horizontal-preto.svg"));
  expect(head.querySelector(".rating-invite-icon")).toBeNull();
});

it("um convite por visita: fechar não pergunta de novo na mesma conta, e outra conta pergunta", async () => {
  profile.id = "aluno-uma-visita";
  routes = { app_rating_prompt: course30 };
  const first = mountShell("/app/cursos");
  const dialog = await screen.findByRole("dialog", { name: "Como está sendo o curso?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Fechar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(within(screen.getByRole("navigation", { name: "Área de membros" })).getByRole("link", { name: "Comunidade" }));
  await screen.findByRole("heading", { level: 1, name: "/app/comunidade" });
  first.unmount();

  mountShell("/app/cursos");
  await settle();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(named("app_rating_prompt")).toHaveLength(1);
  expect(named("app_rating_prompt_dismiss")).toEqual([]);
  cleanup();

  profile.id = "aluno-outra-conta";
  mountShell("/app/cursos");
  expect(await screen.findByRole("dialog", { name: "Como está sendo o curso?" })).toBeVisible();
  expect(named("app_rating_prompt")).toHaveLength(2);
});

it("consulta vazia não gasta a visita: a tela seguinte à aula consulta de novo e mostra o convite do marco", async () => {
  profile.id = "aluno-marco-na-aula";
  routes = { app_rating_prompt: null };
  mountShell("/app/cursos");
  await waitFor(() => expect(named("app_rating_prompt")).toHaveLength(1));
  await settle();
  expect(screen.queryByRole("dialog")).toBeNull();
  await toLesson();
  // O aluno passa dos 30% na aula; a próxima tela fora dela consulta de novo.
  routes = { app_rating_prompt: course30 };
  await settle();
  expect(named("app_rating_prompt")).toHaveLength(1);
  toCourses();
  expect(await screen.findByRole("dialog", { name: "Como está sendo o curso?" })).toBeVisible();
  expect(named("app_rating_prompt")).toHaveLength(2);
});

it.each(["Pular", "Enviar avaliação"])("depois de um cartão (%s), voltar da aula não consulta nem mostra outro na mesma visita", async (action) => {
  profile.id = `aluno-depois-de-${action}`;
  routes = {
    app_rating_prompt: course30, app_rating_prompt_dismiss: null,
    app_rate: (args: Args) => ({ id: "r4", target: args.p_target, stars: args.p_stars, comment: args.p_comment, featured: false, first: true }),
  };
  mountShell("/app/cursos");
  const dialog = await screen.findByRole("dialog", { name: "Como está sendo o curso?" });
  if (action === "Enviar avaliação") fireEvent.click(within(dialog).getByRole("radio", { name: "4 estrelas" }));
  fireEvent.click(within(dialog).getByRole("button", { name: action }));
  if (action === "Enviar avaliação") {
    const close = await within(dialog).findByText("Fechar", { selector: "button" });
    // Fechar depois de 1 s: logo após o envio, o segundo clique de um clique duplo não fecha o sucesso.
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1_100);
    fireEvent.click(close);
  }
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await toLesson();
  toCourses();
  await screen.findByRole("heading", { level: 1, name: "/app/cursos" });
  await settle();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(named("app_rating_prompt")).toHaveLength(1);
});

it("sair para a aula antes da resposta não gasta a visita", async () => {
  profile.id = "aluno-resposta-atrasada";
  let answer: (value: unknown) => void = () => {};
  routes = { app_rating_prompt: () => new Promise((resolve) => { answer = resolve; }) };
  mountShell("/app/cursos");
  await waitFor(() => expect(named("app_rating_prompt")).toHaveLength(1));
  await toLesson();
  answer(course30);
  await settle();
  expect(screen.queryByRole("dialog")).toBeNull();
  routes = { app_rating_prompt: course30 };
  toCourses();
  expect(await screen.findByRole("dialog", { name: "Como está sendo o curso?" })).toBeVisible();
  expect(named("app_rating_prompt")).toHaveLength(2);
});

it("Pular registra a dispensa daquele marco, fecha e devolve o foco ao título da tela", async () => {
  profile.id = "aluno-pular";
  routes = { app_rating_prompt: course30, app_rating_prompt_dismiss: null };
  mountShell("/app/cursos");
  const dialog = await screen.findByRole("dialog", { name: "Como está sendo o curso?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Pular" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(named("app_rating_prompt_dismiss")).toEqual([
    { name: "app_rating_prompt_dismiss", args: { p_kind: "course_30", p_id: "curso-1" } },
  ]));
  expect(named("app_rate")).toEqual([]);
  await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "/app/cursos" })).toHaveFocus());
});

it("na conclusão, o convite vem preenchido; o clique duplo em Enviar avaliação grava uma vez e mostra o sucesso com Fechar, sem dispensar", async () => {
  profile.id = "aluno-enviar";
  routes = {
    app_rating_prompt: { kind: "course_done", target: "course", id: "curso-2", title: "Onboarding de equipes",
      rating: { stars: 3, comment: "Bom começo", featured: false, updated_at: "2026-11-20T10:00:00Z" } },
    app_rate: (args: Args) => ({ id: "r1", target: args.p_target, stars: args.p_stars, comment: args.p_comment, featured: false, first: false }),
  };
  mountShell("/app/comunidade");
  const dialog = await screen.findByRole("dialog", { name: "Como foi o curso?" });
  expect(within(dialog).getByText("Onboarding de equipes")).toBeVisible();
  expect(within(dialog).getByRole("radio", { name: "3 estrelas" })).toBeChecked();
  // O foco abre na nota atual: uma seta a partir de 1 estrela trocaria a nota salva sem querer.
  await waitFor(() => expect(within(dialog).getByRole("radio", { name: "3 estrelas" })).toHaveFocus());
  expect(within(dialog).queryByText(hint)).toBeNull();
  const comment = within(dialog).getByRole("textbox", { name: "Comentário (opcional)" });
  expect(comment).toHaveValue("Bom começo");
  fireEvent.click(within(dialog).getByRole("radio", { name: "5 estrelas" }));
  fireEvent.change(comment, { target: { value: "Recomendo a todos" } });
  const submit = within(dialog).getByRole("button", { name: "Enviar avaliação" });
  fireEvent.click(submit);
  fireEvent.click(submit);
  const sent = await within(dialog).findByRole("status");
  expect(sent).toHaveTextContent("Sua avaliação foi enviada.");
  expect(within(dialog).getByRole("img", { name: "Nota 5 de 5" })).toBeVisible();
  expect(within(dialog).getByText("Recomendo a todos")).toBeVisible();
  expect(within(dialog).queryByRole("textbox")).toBeNull();
  expect(within(dialog).queryByRole("button", { name: "Pular" })).toBeNull();
  // O segundo clique do clique duplo, que cai no Fechar ou fora do diálogo menor, não fecha o sucesso.
  fireEvent.click(within(dialog).getByText("Fechar", { selector: "button" }));
  fireEvent.pointerDown(document.querySelector(".overlay")!);
  expect(screen.getByRole("dialog", { name: "Como foi o curso?" })).toBeVisible();
  // Fechar depois de 1 s: logo após o envio, o segundo clique de um clique duplo não fecha o sucesso.
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1_100);
  fireEvent.click(within(dialog).getByText("Fechar", { selector: "button" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(named("app_rate")).toEqual([{ name: "app_rate", args: { p_target: "course", p_id: "curso-2", p_stars: 5, p_comment: "Recomendo a todos" } }]);
  expect(named("app_rating_prompt_dismiss")).toEqual([]);
  await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "/app/comunidade" })).toHaveFocus());
});

it("o convite do encontro não tem o aviso de depoimento e grava a avaliação do encontro", async () => {
  profile.id = "aluno-encontro";
  routes = {
    app_rating_prompt: { kind: "event", target: "event", id: "encontro-1", title: "Oficina · Planeje o primeiro curso", rating: null },
    app_rate: (args: Args) => ({ id: "r2", target: args.p_target, stars: args.p_stars, comment: args.p_comment, featured: false, first: true }),
  };
  mountShell("/app/encontros-ao-vivo");
  const dialog = await screen.findByRole("dialog", { name: "Como foi o encontro?" });
  expect(dialog).toHaveAccessibleDescription("Oficina · Planeje o primeiro curso. Leva 5 segundos e ajuda muito.");
  expect(within(dialog).getByText("Oficina · Planeje o primeiro curso")).toBeVisible();
  expect(within(dialog).getByRole("textbox", { name: "Comentário (opcional)" })).toHaveAccessibleDescription("0/2.000 caracteres.");
  expect(within(dialog).queryByText(/depoimento/)).toBeNull();
  fireEvent.click(within(dialog).getByRole("radio", { name: "4 estrelas" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Enviar avaliação" }));
  expect(await within(dialog).findByRole("status")).toHaveTextContent("Sua avaliação foi enviada.");
  // Fechar depois de 1 s: logo após o envio, o segundo clique de um clique duplo não fecha o sucesso.
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1_100);
  fireEvent.click(within(dialog).getByText("Fechar", { selector: "button" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(named("app_rate")).toEqual([{ name: "app_rate", args: { p_target: "event", p_id: "encontro-1", p_stars: 4, p_comment: "" } }]);
  expect(named("app_rating_prompt_dismiss")).toEqual([]);
});

it("erro na consulta do convite não mostra nada e a tela segue", async () => {
  profile.id = "aluno-erro";
  routes = { app_rating_prompt: new Error("Falha temporária.") };
  mountShell("/app/cursos");
  await waitFor(() => expect(named("app_rating_prompt")).toHaveLength(1));
  await settle();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("heading", { level: 1, name: "/app/cursos" })).toBeVisible();
});

it.each([
  ["instrutor na área de membros", "instructor", "/app/cursos"],
  ["administrador na área de membros", "admin", "/app/cursos"],
  ["administrador no painel", "admin", "/admin/cursos"],
])("só aluno recebe o convite: %s não consulta", async (_case, role, path) => {
  profile.id = `equipe-${role}-${path}`;
  profile.role = role;
  routes = { app_rating_prompt: course30 };
  mountShell(path);
  await settle();
  expect(named("app_rating_prompt")).toEqual([]);
  expect(screen.queryByRole("dialog")).toBeNull();
});

const course = (fields: Partial<Course> = {}): Course => ({
  id: "curso-pagina", slug: "curso-pagina", title: "Curso da página", description: "<p>Descrição do curso</p>",
  cover_url: null, status: "published", access_mode: "members", plan_ids: [],
  certificate_enabled: false, required_lessons: 10, completed_required_lessons: 0, total_lessons: 10,
  completed_lessons: 0, progress_percent: 0, duration_seconds: 600,
  can_access: true, rating: null, ...fields,
});
const modules = [{ id: "m1", slug: "modulo", title: "Módulo", can_access: true,
  sections: [{ id: "s1", title: "Seção", lessons: [{ id: "l1", title: "Primeira aula", duration_seconds: 600, can_access: true, completed: true }] }] }];
function mountCourse(path = "/app/cursos/curso-pagina") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/app/cursos/:curso" element={<CoursePage />} />
    <Route path="/app/cursos/:curso/:modulo" element={<CoursePage />} />
  </Routes></MemoryRouter></QueryClientProvider>);
}

// Como app_rate: 30% de todas as aulas ou a conclusão, com todas as obrigatórias pela contagem exata.
it.each([
  [3, 10, 0, 10, true],
  [1, 3, 0, 3, true],
  [2, 7, 0, 7, false],
  [0, 0, 0, 0, false],
  [2, 10, 2, 2, true],
  [2, 10, 1, 2, false],
])("botão do curso segue a regra de app_rate: %i de %i aulas e %i de %i obrigatórias concluídas mostra o botão = %s", async (done, total, requiredDone, required, shown) => {
  routes = { app_course: { course: course({ completed_lessons: done, total_lessons: total, completed_required_lessons: requiredDone, required_lessons: required }), modules },
    app_my_rating: null };
  mountCourse();
  await screen.findByRole("heading", { level: 1, name: "Curso da página" });
  if (shown) expect(await screen.findByRole("button", { name: "Avaliar curso" })).toBeVisible();
  else {
    await settle();
    expect(screen.queryByRole("button", { name: /Avaliar curso|Editar avaliação/ })).toBeNull();
    expect(named("app_my_rating")).toEqual([]);
  }
});

it("Avaliar curso abre o formulário com o aviso de depoimento; ao enviar, o sucesso fica no diálogo e o botão vira Editar avaliação", async () => {
  routes = {
    app_course: { course: course({ completed_lessons: 3 }), modules }, app_my_rating: null,
    app_rate: (args: Args) => ({ id: "r3", target: args.p_target, stars: args.p_stars, comment: args.p_comment, featured: false, first: true }),
  };
  mountCourse();
  fireEvent.click(await screen.findByRole("button", { name: "Avaliar curso" }));
  expect(named("app_my_rating")).toEqual([{ name: "app_my_rating", args: { p_target: "course", p_id: "curso-pagina" } }]);
  const dialog = screen.getByRole("dialog", { name: "Avaliação do curso" });
  expect(dialog).toHaveAccessibleDescription("Curso da página");
  expect(within(dialog).getByRole("textbox", { name: "Comentário (opcional)" })).toHaveAccessibleDescription(`0/2.000 caracteres. ${notice}`);
  expect(within(dialog).queryByRole("button", { name: "Pular" })).toBeNull();
  expect(within(dialog).queryByText(hint)).toBeNull();
  fireEvent.click(within(dialog).getByRole("radio", { name: "5 estrelas" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Enviar avaliação" }));
  expect(await within(dialog).findByRole("status")).toHaveTextContent("Sua avaliação foi enviada.");
  expect(within(dialog).queryByRole("textbox")).toBeNull();
  expect(dialog).toHaveAccessibleName("Avaliação do curso");
  expect(named("app_rate")).toEqual([{ name: "app_rate", args: { p_target: "course", p_id: "curso-pagina", p_stars: 5, p_comment: "" } }]);
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.getByRole("dialog", { name: "Avaliação do curso" })).toBeVisible();
  // Fechar depois de 1 s: logo após o envio, o segundo clique de um clique duplo não fecha o sucesso.
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1_100);
  fireEvent.click(within(dialog).getByText("Fechar", { selector: "button" }));
  expect(await screen.findByRole("button", { name: "Editar avaliação" })).toHaveFocus();
});

it("Editar avaliação abre o formulário com a nota e o comentário atuais", async () => {
  routes = { app_course: { course: course({ completed_lessons: 10, progress_percent: 100 }), modules }, app_my_rating: { stars: 4, comment: "Ótimo curso", featured: false, updated_at: "2026-11-20T10:00:00Z" } };
  mountCourse();
  fireEvent.click(await screen.findByRole("button", { name: "Editar avaliação" }));
  const dialog = screen.getByRole("dialog", { name: "Avaliação do curso" });
  expect(within(dialog).getByRole("radio", { name: "4 estrelas" })).toBeChecked();
  expect(within(dialog).getByRole("textbox", { name: "Comentário (opcional)" })).toHaveValue("Ótimo curso");
});

it.each([
  ["equipe", { role: "instructor" }, {}, "/app/cursos/curso-pagina"],
  ["curso sem acesso", {}, { can_access: false }, "/app/cursos/curso-pagina"],
  ["página do módulo", {}, {}, "/app/cursos/curso-pagina/modulo"],
])("sem botão de avaliar o curso: %s", async (_case, who, fields, path) => {
  Object.assign(profile, who);
  routes = { app_course: { course: course({ completed_lessons: 10, progress_percent: 100, ...fields }), modules }, app_my_rating: null };
  mountCourse(path);
  await screen.findAllByRole("heading", { level: 1 });
  await settle();
  expect(screen.queryByRole("button", { name: /Avaliar curso|Editar avaliação/ })).toBeNull();
  expect(named("app_my_rating")).toEqual([]);
});

it("com o portal ligado, o convite e Avaliar curso avisam que a página do curso é aberta ao público", async () => {
  profile.id = "aluno-portal";
  settings.portal_enabled = true;
  routes = { app_rating_prompt: course30 };
  mountShell("/app/cursos");
  const dialog = await screen.findByRole("dialog", { name: "Como está sendo o curso?" });
  expect(within(dialog).getByRole("textbox", { name: "Comentário (opcional)" })).toHaveAccessibleDescription(`0/2.000 caracteres. ${publicNotice}`);
  cleanup();

  routes = { app_course: { course: course({ completed_lessons: 3 }), modules }, app_my_rating: null };
  mountCourse();
  fireEvent.click(await screen.findByRole("button", { name: "Avaliar curso" }));
  expect(within(screen.getByRole("dialog", { name: "Avaliação do curso" })).getByRole("textbox", { name: "Comentário (opcional)" }))
    .toHaveAccessibleDescription(`0/2.000 caracteres. ${publicNotice}`);
});
