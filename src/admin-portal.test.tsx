import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
const { settings, rpc, refetch } = vi.hoisted(() => ({
  settings: {} as Record<string, unknown>,
  rpc: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock("./api", async (importOriginal) => ({ ...await importOriginal<typeof import("./api")>(), rpc, edge: vi.fn() }));
vi.mock("./auth", () => ({
  useBootstrap: () => ({ data: { profile: { id: "admin-1", role: "admin" }, settings, plans: [] }, isPending: false, isFetching: false, error: null, refetch }),
  useAuth: () => ({ session: { access_token: "token", user: { id: "admin-1" } } }),
}));
import { cache } from "./api";
import { AdminSettings, CourseEditor } from "./pages/admin";
import { articles } from "./pages/help-content";
import { helpPathFor } from "./pages/help-paths";

const course = { id: "c", title: "Curso editorial", slug: "editorial", description: "", status: "published", access_mode: "members", plan_ids: [], certificate_enabled: false, portal_hidden: false };

beforeEach(() => {
  // Instalação antiga: o bootstrap chega sem as chaves do portal e da cor.
  for (const key of Object.keys(settings)) delete settings[key];
  Object.assign(settings, { name: "Icarus", name_revision: 0, modules: {} });
  rpc.mockReset();
  rpc.mockImplementation(async (name: string) => name === "app_admin_list" ? { items: [course], total: 1, page: 1, page_size: 20 } : {});
  refetch.mockReset();
  refetch.mockResolvedValue({});
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); cache.clear(); });

function show(path: string) {
  return render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/configuracoes" element={<AdminSettings />} />
          <Route path="/admin/cursos/:id" element={<CourseEditor />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const calls = (name: string) => rpc.mock.calls.filter(([called]) => called === name).map(([, args]) => args);

it("a aba Portal público liga o portal por AJAX e mostra o endereço sem link para o portal", async () => {
  show("/admin/configuracoes?aba=portal");
  const toggle = screen.getByRole("switch", { name: "Portal público" });
  expect(toggle).toHaveAttribute("aria-checked", "false");
  expect(toggle).toHaveAccessibleDescription("Ligado, a página inicial passa a ser o catálogo aberto ao público, com a página de cada curso e as aulas de prévia. Desligado, a primeira tela continua sendo a de entrar.");
  expect(screen.getByText(`${location.origin}/sitemap.xml`)).toBeInTheDocument();
  expect(screen.getByText("Para ver como um visitante, abra o endereço numa janela anônima.")).toBeInTheDocument();
  expect(screen.getByText("Para o Google e as redes sociais verem as páginas, a instalação precisa encaminhar as rotas públicas para a Edge portal, como explica o guia de instalação.")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Abrir o portal" })).not.toBeInTheDocument();
  fireEvent.click(toggle);
  await waitFor(() => expect(calls("app_admin_save_portal")).toEqual([{ p_enabled: true, p_title: null, p_subtitle: null }]));
  expect(await screen.findByText("Portal público ligado.")).toBeInTheDocument();
  expect(refetch).toHaveBeenCalled();
});

it("salva o topo do catálogo sem mexer no interruptor e recusa título longo antes do servidor", async () => {
  show("/admin/configuracoes?aba=portal");
  const title = screen.getByRole("textbox", { name: "Título do topo" });
  expect(title).toHaveValue("Cursos");
  expect(screen.getByRole("textbox", { name: "Frase do topo" })).toHaveValue("");
  fireEvent.input(title, { target: { value: "a".repeat(81) } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar topo do catálogo" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Informe o título do topo, com até 80 caracteres.");
  expect(calls("app_admin_save_portal")).toEqual([]);
  fireEvent.input(title, { target: { value: "Escola Exemplo" } });
  fireEvent.input(screen.getByRole("textbox", { name: "Frase do topo" }), { target: { value: "Cursos práticos" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar topo do catálogo" }));
  expect(await screen.findByText("Topo do catálogo salvo.")).toBeInTheDocument();
  expect(calls("app_admin_save_portal")).toEqual([{ p_enabled: null, p_title: "Escola Exemplo", p_subtitle: "Cursos práticos" }]);
});

it("Cor da marca escolhe pela amostra, mostra o contraste e só envia cor válida", async () => {
  show("/admin/configuracoes?aba=marca");
  const code = screen.getByRole("textbox", { name: "Código da cor" });
  expect(code).toHaveValue("#000000");
  expect(screen.getByRole("radiogroup")).toBeInTheDocument();
  expect(screen.getByLabelText("Escolher no seletor")).toHaveAttribute("type", "color");
  fireEvent.click(screen.getByRole("radio", { name: "Azul" }));
  expect(code).toHaveValue("#1d4ed8");
  expect(screen.getByRole("radio", { name: "Azul" })).toBeChecked();
  expect(screen.getByText("Contraste do texto branco de 6,7:1")).toBeInTheDocument();

  fireEvent.change(code, { target: { value: "#777777" } });
  // 4,48 arredondaria para 4,5 ao lado da recusa; o indicador corta a casa.
  expect(screen.getByText("Contraste do texto branco de 4,4:1")).toBeInTheDocument();
  expect(screen.getByText("Escolha uma cor mais escura. O texto branco precisa de contraste de pelo menos 4,5:1.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Salvar cor" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Escolha uma cor mais escura. O texto branco precisa de contraste de pelo menos 4,5:1.");
  fireEvent.change(code, { target: { value: "#12345" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar cor" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Use uma cor no formato #RRGGBB."));
  expect(calls("app_admin_save_brand_color")).toEqual([]);

  fireEvent.change(code, { target: { value: "#1D4ED8" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar cor" }));
  expect(await screen.findByText("Cor da marca salva.")).toBeInTheDocument();
  expect(calls("app_admin_save_brand_color")).toEqual([{ p_color: "#1d4ed8" }]);
});

it("o editor do curso marca Esconder do portal público e salva portal_hidden", async () => {
  show("/admin/cursos/c");
  const hidden = await screen.findByRole("checkbox", { name: "Esconder do portal público" });
  expect(hidden).not.toBeChecked();
  expect(hidden).toHaveAccessibleDescription("O curso fica fora do catálogo aberto, do sitemap e das páginas públicas, e as prévias dele não abrem para visitantes. Para os membros nada muda.");
  fireEvent.click(hidden);
  fireEvent.click(screen.getByRole("button", { name: "Salvar curso" }));
  await waitFor(() => expect(calls("app_admin_save")).toEqual([
    { p_entity: "courses", p_id: "c", p_data: expect.objectContaining({ title: "Curso editorial", portal_hidden: true }) },
  ]));
});

it("a aba Portal público abre o artigo que explica o portal", () => {
  expect(helpPathFor("/admin/configuracoes", "?aba=portal")).toBe("/ajuda/portal-publico");
  const article = articles.find(({ slug }) => slug === "portal-publico");
  expect(article).toMatchObject({ title: "Abrir os cursos ao público", category: "configuracoes" });
  expect(article?.related).toEqual(expect.arrayContaining(["marca-da-plataforma", "criar-curso", "avaliacoes"]));
});
