import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
const { context, edge, auth } = vi.hoisted(() => ({
  context: {} as Record<string, unknown>,
  edge: vi.fn(),
  auth: { session: null as unknown, loading: false },
}));
vi.mock("./api", async (importOriginal) => ({ ...await importOriginal<typeof import("./api")>(), edge }));
vi.mock("./auth", () => ({
  useBootstrap: () => ({
    data: { profile: { id: "admin-1", role: "admin" }, settings: { name: "Escola", name_revision: 0, brand_color: "#1d4ed8", modules: {} }, plans: [] },
    isPending: false, isFetching: false, error: null, refetch: vi.fn(),
  }),
  useAuth: () => auth,
}));
import { cache } from "./api";
import { AdminSettings } from "./pages/admin";
import { Access } from "./pages/access";
import { articles } from "./pages/help-content";
import { helpPathFor } from "./pages/help-paths";

const storage = "http://127.0.0.1:58521/storage/v1/object/public/icarus-brand/";
const lightLogo = "logo/light-11111111-1111-4111-8111-111111111111.png";
const accessLogo = "access/logo-33333333-3333-4333-8333-333333333333.png";
const split = {
  layout: "split", flipped: false, title: "", description: "", text_color: "white", background: "default",
  background_path: null, logo_path: null, logo_ratio: null,
};

beforeEach(() => {
  for (const key of Object.keys(context)) delete context[key];
  Object.assign(context, {
    name: "Escola", brand_color: "#1d4ed8", logo_light: lightLogo, modules: {}, portal_enabled: false, registration_enabled: true,
    legal_ready: true, legal_versions: [], plans: [], access_screen: { ...split },
  });
  reads = 0;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).includes("app_public_context")) reads++;
    return new Response(JSON.stringify(String(input).includes("app_public_context") ? context : {}), { headers: { "content-type": "application/json" } });
  }));
  // Como a Edge: grava o que chegou e devolve a tela salva.
  edge.mockReset();
  edge.mockImplementation(async (_name: string, body: FormData) => {
    const access_screen = { ...JSON.parse(String(body.get("settings"))), logo_ratio: null };
    context.access_screen = access_screen;
    return { access_screen };
  });
  auth.session = { access_token: "token", user: { id: "admin-1" } };
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); cache.clear(); vi.unstubAllGlobals(); });

function show(path = "/admin/configuracoes?aba=acesso") {
  return render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/admin/configuracoes" element={<AdminSettings />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const preview = () => document.querySelector<HTMLElement>(".admin-access-stage .access-screen")!;
let reads = 0;
const leaving = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

it("a aba Tela de acesso mostra os cinco layouts, o interruptor, as três abas e Salvar desligado sem alteração", async () => {
  show();
  expect(screen.getByRole("heading", { level: 1, name: "Tela de acesso" })).toBeInTheDocument();
  const layouts = await screen.findByRole("radiogroup", { name: "Layout da tela de acesso" });
  expect(within(layouts).getAllByRole("radio").map((radio) => radio.closest("label")?.textContent))
    .toEqual(["Clássico", "Moderno", "Tela dividida", "Tela cheia", "Flutuante"]);
  expect(within(layouts).getByRole("radio", { name: "Tela dividida" })).toBeChecked();
  const flip = screen.getByRole("switch", { name: "Alternar disposição" });
  expect(flip).toHaveAttribute("aria-checked", "false");
  expect(flip).toHaveAccessibleDescription("Inverte a posição dos elementos na tela de acesso.");
  const tabs = screen.getByRole("tablist", { name: "Personalização da tela de acesso" });
  expect(within(tabs).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Textos", "Plano de fundo", "Logotipo"]);
  expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
  expect(document.querySelector("[data-tour='admin-settings-access']")).not.toBeNull();
});

it("layout, inverter e título mudam a prévia, e Salvar grava tudo numa requisição", async () => {
  show();
  fireEvent.click(await screen.findByRole("radio", { name: "Flutuante" }));
  fireEvent.click(screen.getByRole("switch", { name: "Alternar disposição" }));
  fireEvent.input(screen.getByRole("textbox", { name: "Título de destaque" }), { target: { value: "Venda mais pelo WhatsApp" } });
  expect(screen.getByText("24/100")).toBeInTheDocument();
  expect(screen.getByRole("switch", { name: "Alternar disposição" })).toHaveAttribute("aria-checked", "true");
  expect(preview()).toHaveAttribute("data-layout", "floating");
  expect(preview()).toHaveAttribute("data-flipped", "true");
  expect(preview().querySelector(".access-visual-title")).toHaveTextContent("Venda mais pelo WhatsApp");

  const before = reads;
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByText("Tela de acesso salva.")).toBeInTheDocument();
  expect(edge).toHaveBeenCalledTimes(1);
  const [name, body] = edge.mock.calls[0] as [string, FormData];
  expect(name).toBe("upload");
  expect(body.get("kind")).toBe("access-screen");
  expect(JSON.parse(String(body.get("settings")))).toEqual({
    layout: "floating", flipped: true, title: "Venda mais pelo WhatsApp", description: "", text_color: "white",
    background: "default", background_path: null, logo_path: null,
  });
  expect(body.has("logo")).toBe(false);
  expect(body.has("background")).toBe(false);
  await waitFor(() => expect(reads).toBeGreaterThan(before));
  expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
});

it("Cancelar volta ao salvo sem chamar o servidor, e só a alteração pendente avisa ao sair", async () => {
  show();
  fireEvent.click(await screen.findByRole("radio", { name: "Moderno" }));
  fireEvent.click(screen.getByRole("switch", { name: "Alternar disposição" }));
  fireEvent.input(screen.getByRole("textbox", { name: "Título de destaque" }), { target: { value: "Aprenda com quem faz" } });
  expect(leaving()).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

  expect(screen.getByRole("radio", { name: "Tela dividida" })).toBeChecked();
  expect(screen.getByRole("switch", { name: "Alternar disposição" })).toHaveAttribute("aria-checked", "false");
  expect(screen.getByRole("textbox", { name: "Título de destaque" })).toHaveValue("");
  expect(preview()).toHaveAttribute("data-layout", "split");
  expect(preview()).toHaveAttribute("data-flipped", "false");
  expect(preview().querySelector(".access-visual-title")).toBeNull();
  expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  expect(leaving()).toBe(false);
  expect(edge).not.toHaveBeenCalled();
});

it("recusa título longo antes do servidor e mantém o rascunho quando o servidor recusa", async () => {
  show();
  const title = await screen.findByRole("textbox", { name: "Título de destaque" });
  fireEvent.input(title, { target: { value: "a".repeat(101) } });
  expect(screen.getByText("101/100")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("O título de destaque tem até 100 caracteres.");
  expect(edge).not.toHaveBeenCalled();

  edge.mockRejectedValueOnce(new Error("Imagem indisponível. Envie o arquivo novamente."));
  fireEvent.input(title, { target: { value: "Aprenda com quem faz" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Imagem indisponível. Envie o arquivo novamente."));
  expect(title).toHaveValue("Aprenda com quem faz");
  expect(preview().querySelector(".access-visual-title")).toHaveTextContent("Aprenda com quem faz");
});

it("Plano de fundo mostra a cor da marca com o caminho até ela, e o fundo escolhido vai para a prévia", async () => {
  const view = show();
  const texts = await screen.findByRole("tab", { name: "Textos" });
  texts.focus();
  fireEvent.keyDown(texts, { key: "ArrowRight" });
  const tab = screen.getByRole("tab", { name: "Plano de fundo" });
  expect(tab).toHaveAttribute("aria-selected", "true");
  expect(tab).toHaveFocus();
  fireEvent.keyDown(tab, { key: "End" });
  expect(screen.getByRole("tab", { name: "Logotipo" })).toHaveFocus();
  fireEvent.keyDown(screen.getByRole("tab", { name: "Logotipo" }), { key: "Home" });
  expect(texts).toHaveFocus();
  fireEvent.click(tab);

  const panel = screen.getByRole("tabpanel", { name: "Plano de fundo" });
  expect(within(panel).getByText("#1d4ed8")).toBeInTheDocument();
  expect(within(panel).getByRole("link", { name: "Alterar a cor da marca" })).toHaveAttribute("href", "/admin/configuracoes?aba=marca#cor-da-marca");
  const backgrounds = within(panel).getByRole("radiogroup", { name: "Planos de fundo" });
  expect(within(backgrounds).getAllByRole("radio")).toHaveLength(8);
  expect(within(backgrounds).getByRole("radio", { name: "Padrão" })).toBeChecked();
  fireEvent.click(within(backgrounds).getByRole("radio", { name: "Grade" }));
  expect(preview().querySelector(".access-visual")).toHaveAttribute("data-background", "grid");
  view.unmount();

  show("/admin/configuracoes?aba=marca#cor-da-marca");
  await waitFor(() => expect(screen.getByRole("textbox", { name: "Código da cor" })).toHaveFocus());
  expect(document.getElementById("cor-da-marca")).toHaveTextContent("Também colore os planos de fundo da tela de acesso.");
});

it("a cor Preto e a descrição apagada aparecem na prévia", async () => {
  context.access_screen = { ...split, title: "Aprenda com quem faz", description: "Cursos práticos." };
  show();
  expect((await screen.findByRole("radio", { name: "Branco" }))).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: "Preto" }));
  expect(preview()).toHaveAttribute("data-text", "black");
  expect(preview().querySelector(".access-visual-description")).toHaveTextContent("Cursos práticos.");
  fireEvent.input(screen.getByRole("textbox", { name: "Descrição" }), { target: { value: " \n " } });
  expect(screen.getByText("0/300")).toBeInTheDocument();
  expect(preview().querySelector(".access-visual-description")).toBeNull();
});

it("a prévia desenha o mesmo lado visual da tela de entrar, sem título de página, main nem id", async () => {
  context.access_screen = { ...split, title: "Aprenda com quem faz", description: "Cursos práticos.\nNo seu ritmo.", background: "grid" };
  show();
  await screen.findByRole("radiogroup", { name: "Layout da tela de acesso" });
  const stage = document.querySelector<HTMLElement>(".admin-access-stage")!;
  expect(stage).toHaveAttribute("inert");
  expect(stage.querySelector("h1, main, [id]")).toBeNull();
  expect(within(stage).getByText("Entre na sua área de membros")).toBeInTheDocument();
  for (const label of ["Esqueci minha senha", "Entrar", "Criar conta", "Termos de uso", "Privacidade"]) expect(within(stage).getByText(label)).toBeInTheDocument();
  const sample = stage.querySelector(".access-visual")!.outerHTML;
  cleanup();
  cache.clear();

  auth.session = null;
  render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={["/entrar"]}><Access mode="login" /></MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByLabelText("Email");
  expect(document.querySelector(".access-visual")!.outerHTML).toBe(sample);
});

it("Visualizar em tela cheia abre a mesma prévia num diálogo que fecha", async () => {
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Visualizar em tela cheia" }));
  const dialog = await screen.findByRole("dialog", { name: "Pré-visualização em tela cheia" });
  expect(dialog).toHaveAccessibleDescription("A tela de acesso com as alterações ainda não salvas.");
  expect(dialog.querySelector('.access-screen[data-layout="split"]')).not.toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: "Fechar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("Logotipo mostra a logo em uso e o link para baixá-la", async () => {
  const view = show();
  fireEvent.click(await screen.findByRole("tab", { name: "Logotipo" }));
  let panel = screen.getByRole("tabpanel", { name: "Logotipo" });
  expect(within(panel).getByText("Logo de Plataforma e marca")).toBeInTheDocument();
  expect(within(panel).getByRole("link", { name: "Baixar logo" })).toHaveAttribute("href", storage + lightLogo);
  expect(within(panel).getByRole("link", { name: "Baixar logo" })).toHaveAttribute("download");
  view.unmount();
  cache.clear();

  context.access_screen = { ...split, logo_path: accessLogo, logo_ratio: 4 };
  show();
  fireEvent.click(await screen.findByRole("tab", { name: "Logotipo" }));
  panel = screen.getByRole("tabpanel", { name: "Logotipo" });
  expect(within(panel).getByText("Logo exclusiva da tela de acesso")).toBeInTheDocument();
  expect(within(panel).getByRole("link", { name: "Baixar logo" })).toHaveAttribute("href", storage + accessLogo);
});

it("a aba Tela de acesso abre o artigo que explica a personalização", () => {
  expect(helpPathFor("/admin/configuracoes", "?aba=acesso")).toBe("/ajuda/tela-de-acesso");
  const article = articles.find(({ slug }) => slug === "tela-de-acesso");
  expect(article).toMatchObject({ title: "Personalizar a tela de acesso", category: "configuracoes" });
  expect(article?.related).toEqual(["marca-da-plataforma", "portal-publico"]);
  expect(articles.find(({ slug }) => slug === "marca-da-plataforma")?.related).toContain("tela-de-acesso");
});
