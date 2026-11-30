import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
const { context, edge, auth, optimizeFile } = vi.hoisted(() => ({
  context: {} as Record<string, unknown>,
  edge: vi.fn(),
  auth: { session: null as unknown, loading: false },
  optimizeFile: vi.fn(),
}));
vi.mock("./api", async (importOriginal) => ({ ...await importOriginal<typeof import("./api")>(), edge }));
vi.mock("./optimize", async (importOriginal) => ({ ...await importOriginal<typeof import("./optimize")>(), optimizeFile }));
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
  size = { width: 1920, height: 1080 };
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ ...size, close: vi.fn() })));
  optimizeFile.mockReset();
  optimizeFile.mockImplementation(async () => optimized(409600));
  URL.createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
  URL.revokeObjectURL = vi.fn();
  // O jsdom não tem Blob.arrayBuffer, que checkImageFile usa para ler o cabeçalho.
  Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(this);
    });
  };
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
let size = { width: 1920, height: 1080 };
const optimized = (bytes: number) => new File([new Uint8Array(bytes)], "fundo.webp", { type: "image/webp" });
const pngBytes = () => {
  const bytes = new Uint8Array(64);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  return bytes;
};
const savedBackground = "access/background-44444444-4444-4444-8444-444444444444.webp";
const choose = (label: string, file: File) => fireEvent.change(screen.getByLabelText(label, { selector: "input" }), { target: { files: [file] } });
const sent = () => edge.mock.calls[0][1] as FormData;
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

it("o aviso de saída segue a alteração real: digitar e apagar, arquivo recusado e logo nova removida não avisam", async () => {
  show();
  const title = await screen.findByRole("textbox", { name: "Título de destaque" });
  fireEvent.input(title, { target: { value: "Oi" } });
  expect(leaving()).toBe(true);
  fireEvent.input(title, { target: { value: "" } });
  expect(leaving()).toBe(false);

  // Como no navegador, escolher arquivo dispara input no formulário.
  fireEvent.click(screen.getByRole("tab", { name: "Plano de fundo" }));
  size = { width: 1280, height: 720 };
  fireEvent.input(screen.getByLabelText("Anexar imagem", { selector: "input" }));
  choose("Anexar imagem", new File([pngBytes()], "pequena.png", { type: "image/png" }));
  await waitFor(() => expect(screen.getByRole("tabpanel", { name: "Plano de fundo" })).toHaveTextContent("A imagem precisa ter pelo menos 1920 × 1080 pixels."));
  expect(leaving()).toBe(false);

  fireEvent.click(screen.getByRole("tab", { name: "Logotipo" }));
  const panel = screen.getByRole("tabpanel", { name: "Logotipo" });
  size = { width: 960, height: 240 };
  fireEvent.input(screen.getByLabelText("Trocar logo", { selector: "input" }));
  choose("Trocar logo", new File([pngBytes()], "nova-logo.png", { type: "image/png" }));
  expect(await within(panel).findByText("nova-logo.png")).toBeInTheDocument();
  expect(leaving()).toBe(true);
  fireEvent.click(within(panel).getByRole("button", { name: "Remover logo exclusiva" }));
  expect(leaving()).toBe(false);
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
  expect(within(panel).getByRole("link", { name: "Baixar logo" })).toHaveAttribute("href", storage + lightLogo + "?download=");
  expect(within(panel).getByRole("link", { name: "Baixar logo" })).toHaveAttribute("download");
  view.unmount();
  cache.clear();

  context.access_screen = { ...split, logo_path: accessLogo, logo_ratio: 4 };
  show();
  fireEvent.click(await screen.findByRole("tab", { name: "Logotipo" }));
  panel = screen.getByRole("tabpanel", { name: "Logotipo" });
  expect(within(panel).getByText("Logo exclusiva da tela de acesso")).toBeInTheDocument();
  expect(within(panel).getByRole("link", { name: "Baixar logo" })).toHaveAttribute("href", storage + accessLogo + "?download=");
});

it("imagem de 1920 × 1080 vira o fundo Imagem, aparece na prévia e só o arquivo otimizado sobe", async () => {
  show();
  fireEvent.click(await screen.findByRole("tab", { name: "Plano de fundo" }));
  const panel = screen.getByRole("tabpanel", { name: "Plano de fundo" });
  expect(within(panel).getByText("Ou envie seu próprio arquivo")).toBeInTheDocument();
  expect(within(panel).getByRole("button", { name: "Anexar imagem" }))
    .toHaveAccessibleDescription("Formatos: PNG, JPG ou WebP (até 500 KB depois de otimizada) · Tamanho mínimo: 1920 × 1080 pixels");
  expect(screen.getByLabelText("Anexar imagem", { selector: "input" })).toHaveAttribute("accept", "image/png,image/jpeg,image/webp");
  // A região viva já existe vazia; só o texto muda, para o leitor de tela anunciar.
  const status = within(panel).getByRole("status");
  expect(status).toBeEmptyDOMElement();
  const original = new File([pngBytes()], "praia.png", { type: "image/png" });
  choose("Anexar imagem", original);
  expect(within(panel).getByRole("status")).toBe(status);
  expect(status).toHaveTextContent("Otimizando a imagem…");

  expect(await within(panel).findByRole("radio", { name: "Imagem" })).toBeChecked();
  expect(status).toBeEmptyDOMElement();
  expect(createImageBitmap).toHaveBeenCalledWith(original);
  expect(optimizeFile).toHaveBeenCalledWith(original);
  expect(preview().querySelector<HTMLElement>(".access-visual")!.style.backgroundImage).toContain("blob:fundo.webp");

  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByText("Tela de acesso salva.")).toBeInTheDocument();
  expect(sent().get("background")).toBe(await optimizeFile.mock.results[0].value);
  expect(JSON.parse(String(sent().get("settings")))).toMatchObject({ background: "image", background_path: null });
  expect(sent().has("logo")).toBe(false);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fundo.webp");
});

it("recusa imagem pequena, de outro formato, pesada ou acima de 4096 px mesmo otimizada, sem criar o fundo Imagem", async () => {
  show();
  fireEvent.click(await screen.findByRole("tab", { name: "Plano de fundo" }));
  const panel = screen.getByRole("tabpanel", { name: "Plano de fundo" });
  const huge = "A imagem do plano de fundo precisa ter no máximo 4096 px de cada lado.";
  // Peso nulo: a otimização não ganhou e devolveu o original, que é o que sobe.
  for (const [file, dimensions, weight, message] of [
    [new File([pngBytes()], "pequena.png", { type: "image/png" }), { width: 1280, height: 720 }, 409600, "A imagem precisa ter pelo menos 1920 × 1080 pixels."],
    [new File(["GIF89a"], "anima.gif", { type: "image/gif" }), size, 409600, "A imagem do plano de fundo precisa ser PNG, JPG ou WebP."],
    [new File([pngBytes()], "pesada.jpg", { type: "image/jpeg" }), size, 614400, "Mesmo otimizada, a imagem ficou com 600 KB. O limite é 500 KB."],
    [new File([pngBytes()], "panorama.png", { type: "image/png" }), { width: 4097, height: 1080 }, 409600, huge],
    [new File([pngBytes()], "alta.jpg", { type: "image/jpeg" }), { width: 1920, height: 4097 }, null, huge],
  ] as const) {
    size = dimensions;
    optimizeFile.mockImplementation(async (original: File) => weight === null ? original : optimized(weight));
    choose("Anexar imagem", file);
    await waitFor(() => expect(within(panel).getByRole("alert")).toHaveTextContent(message));
    expect(within(panel).queryByRole("radio", { name: "Imagem" })).toBeNull();
  }
  expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  expect(edge).not.toHaveBeenCalled();
});

it("foto acima de 4096 px que a otimização reduz é aceita, porque o teto vale para o arquivo que sobe", async () => {
  show();
  fireEvent.click(await screen.findByRole("tab", { name: "Plano de fundo" }));
  const original = new File([pngBytes()], "camera.jpg", { type: "image/jpeg" }), reduced = optimized(409600);
  optimizeFile.mockImplementation(async () => reduced);
  vi.stubGlobal("createImageBitmap", vi.fn(async (file: Blob) => ({ ...(file === original ? { width: 6000, height: 4000 } : { width: 3135, height: 2090 }), close: vi.fn() })));
  choose("Anexar imagem", original);
  expect(await screen.findByRole("radio", { name: "Imagem" })).toBeChecked();
  expect(createImageBitmap).toHaveBeenCalledWith(reduced);
});

it("imagem trocada por um fundo pronto não sobe, e Cancelar descarta a imagem e libera a URL", async () => {
  const view = show();
  fireEvent.click(await screen.findByRole("tab", { name: "Plano de fundo" }));
  choose("Anexar imagem", new File([pngBytes()], "praia.png", { type: "image/png" }));
  expect(await screen.findByRole("radio", { name: "Imagem" })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: "Grade" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByText("Tela de acesso salva.")).toBeInTheDocument();
  expect(JSON.parse(String(sent().get("settings")))).toMatchObject({ background: "grid", background_path: null });
  expect(sent().has("background")).toBe(false);
  view.unmount();
  cache.clear();
  edge.mockClear();

  context.access_screen = { ...split };
  show();
  fireEvent.click(await screen.findByRole("tab", { name: "Plano de fundo" }));
  choose("Anexar imagem", new File([pngBytes()], "praia.png", { type: "image/png" }));
  expect(await screen.findByRole("radio", { name: "Imagem" })).toBeChecked();
  vi.mocked(URL.revokeObjectURL).mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByRole("radio", { name: "Imagem" })).toBeNull();
  expect(screen.getByRole("radio", { name: "Padrão" })).toBeChecked();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fundo.webp");
  expect(edge).not.toHaveBeenCalled();
});

it("Trocar logo mostra o arquivo escolhido na linha e na prévia, e Salvar envia a logo", async () => {
  show();
  fireEvent.click(await screen.findByRole("tab", { name: "Logotipo" }));
  const panel = screen.getByRole("tabpanel", { name: "Logotipo" });
  expect(within(panel).getByText("SVG, PNG ou WebP · até 500 KB · PNG e WebP com pelo menos 240 × 60 px, de preferência com fundo transparente")).toBeInTheDocument();
  expect(within(panel).queryByRole("button", { name: "Remover logo exclusiva" })).toBeNull();
  expect(screen.getByLabelText("Trocar logo", { selector: "input" })).toHaveAttribute("accept", "image/png,image/webp,image/svg+xml");
  size = { width: 960, height: 240 };
  const logo = new File([pngBytes()], "nova-logo.png", { type: "image/png" });
  choose("Trocar logo", logo);

  expect(await within(panel).findByText("nova-logo.png")).toBeInTheDocument();
  expect(preview().querySelector(".access-logo img")).toHaveAttribute("src", "blob:nova-logo.png");
  expect(within(panel).getByRole("button", { name: "Remover logo exclusiva" })).toBeInTheDocument();
  // Com o Form alterado, como no navegador (o campo de arquivo dispara input), Baixar não passa pelo aviso de saída.
  fireEvent.input(screen.getByLabelText("Trocar logo", { selector: "input" }));
  expect(leaving()).toBe(true);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const download = within(panel).getByRole("link", { name: "Baixar logo" });
  expect(download).toHaveAttribute("href", "blob:nova-logo.png");
  expect(download).toHaveAttribute("download", "nova-logo.png");
  fireEvent.click(download);
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByText("Tela de acesso salva.")).toBeInTheDocument();
  expect(sent().get("logo")).toBe(logo);
  expect(sent().has("background")).toBe(false);
});

it("Remover logo exclusiva volta à logo de Plataforma e marca e grava logo_path nulo", async () => {
  context.access_screen = { ...split, logo_path: accessLogo, logo_ratio: 4 };
  show();
  fireEvent.click(await screen.findByRole("tab", { name: "Logotipo" }));
  const panel = screen.getByRole("tabpanel", { name: "Logotipo" });
  fireEvent.click(within(panel).getByRole("button", { name: "Remover logo exclusiva" }));
  expect(within(panel).getByText("Logo de Plataforma e marca")).toBeInTheDocument();
  expect(within(panel).queryByRole("button", { name: "Remover logo exclusiva" })).toBeNull();
  expect(preview().querySelector(".access-logo img")).toHaveAttribute("src", storage + lightLogo);
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByText("Tela de acesso salva.")).toBeInTheDocument();
  expect(JSON.parse(String(sent().get("settings")))).toMatchObject({ logo_path: null });
  expect(sent().has("logo")).toBe(false);
});

it("com a imagem salva trocada em outra sessão, a recusa aparece e o fundo Imagem continua marcado", async () => {
  context.access_screen = { ...split, background: "image", background_path: savedBackground };
  show();
  fireEvent.click(await screen.findByRole("tab", { name: "Plano de fundo" }));
  expect(screen.getByRole("radio", { name: "Imagem" })).toBeChecked();
  edge.mockRejectedValueOnce(new Error("Imagem indisponível. Envie o arquivo novamente."));
  fireEvent.click(screen.getByRole("tab", { name: "Textos" }));
  fireEvent.input(screen.getByRole("textbox", { name: "Título de destaque" }), { target: { value: "Aprenda com quem faz" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Imagem indisponível. Envie o arquivo novamente."));
  expect(JSON.parse(String(sent().get("settings")))).toMatchObject({ background: "image", background_path: savedBackground });
  fireEvent.click(screen.getByRole("tab", { name: "Plano de fundo" }));
  expect(screen.getByRole("radio", { name: "Imagem" })).toBeChecked();
  expect(preview().querySelector<HTMLElement>(".access-visual")!.style.backgroundImage).toContain(storage + savedBackground);
});

it("a aba Tela de acesso abre o artigo que explica a personalização", () => {
  expect(helpPathFor("/admin/configuracoes", "?aba=acesso")).toBe("/ajuda/tela-de-acesso");
  const article = articles.find(({ slug }) => slug === "tela-de-acesso");
  expect(article).toMatchObject({ title: "Personalizar a tela de acesso", category: "configuracoes" });
  expect(article?.related).toEqual(["marca-da-plataforma", "portal-publico"]);
  expect(articles.find(({ slug }) => slug === "marca-da-plataforma")?.related).toContain("tela-de-acesso");
});
