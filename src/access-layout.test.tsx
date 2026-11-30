import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
import type { Session } from "@supabase/supabase-js";
import { cache, client } from "./api";
import { AuthProvider } from "./auth";
import { AccessLayout } from "./access-layout";
import { accessScreenProblem, classicScreen, readAccessScreen, type AccessScreen } from "./access-screen";
import { Access, Callback, Legal, PasswordSetup } from "./pages/access";

const storage = "http://127.0.0.1:58521/storage/v1/object/public/icarus-brand/";
const lightLogo = "logo/light-11111111-1111-4111-8111-111111111111.png";
const accessLogo = "access/logo-33333333-3333-4333-8333-333333333333.png";
const background = "access/background-44444444-4444-4444-8444-444444444444.webp";
const split: AccessScreen = {
  layout: "split", flipped: false, title: "Aprenda com quem faz", description: "Cursos práticos para a sua equipe.",
  text_color: "white", background: "grid", background_path: null, logo_path: null, logo_ratio: null,
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let reply: "hang" | "fail" | Record<string, unknown>;
const context = (screen: Partial<AccessScreen> = {}, fields: Record<string, unknown> = {}) => ({
  name: "Escola", brand_color: "#1d4ed8", logo_light: lightLogo, registration_enabled: false, legal_ready: false,
  legal_versions: [], plans: [], access_screen: { ...split, ...screen }, ...fields,
});

function mount(url: string) {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    if (!String(input).includes("app_public_context")) return json({});
    if (reply === "hang") return new Promise<Response>(() => {});
    return reply === "fail" ? json({ message: "Falha interna." }, 500) : json(reply);
  }));
  return render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={[url]}>
        <AuthProvider>
          <Routes>
            <Route path="/entrar" element={<Access mode="login" />} />
            <Route path="/cadastro" element={<Access mode="register" />} />
            <Route path="/recuperar" element={<Access mode="forgot" />} />
            <Route path="/redefinir-senha" element={<Access mode="reset" />} />
            <Route path="/confirmar-email" element={<Access mode="confirm" />} />
            <Route path="/auth/callback" element={<Callback />} />
            <Route path="/primeira-senha" element={<PasswordSetup />} />
            <Route path="/termos" element={<Legal kind="terms" />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const frame = () => document.querySelector<HTMLElement>(".access-screen");
const visual = () => document.querySelector<HTMLElement>("aside.access-visual");
async function login() {
  await screen.findByLabelText("Email");
  return document.querySelector("main")!;
}

beforeEach(() => {
  reply = context();
  cache.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  cache.clear();
});

it("lê a personalização: ausente ou fora da lista vira o Clássico, e cada campo inválido cai no padrão", () => {
  expect(readAccessScreen(undefined)).toEqual(classicScreen);
  expect(readAccessScreen({ ...split, layout: "wide" })).toEqual(classicScreen);
  expect(classicScreen.layout).toBe("classic");
  expect(readAccessScreen(split)).toEqual(split);
  expect(readAccessScreen({ ...split, background: "image", background_path: null })).toMatchObject({ background: "default" });
  expect(readAccessScreen({ ...split, background: "image", background_path: background })).toMatchObject({ background: "image", background_path: background });
  expect(readAccessScreen({ ...split, logo_path: lightLogo, logo_ratio: 4 }).logo_path).toBeNull();
  expect(readAccessScreen({ ...split, flipped: "sim", text_color: "red", background: "stars", title: 7 }))
    .toMatchObject({ flipped: false, text_color: classicScreen.text_color, background: classicScreen.background, title: "" });
});

it("confere a personalização com as recusas do banco, contando pontos de código do texto aparado", () => {
  expect(accessScreenProblem(split)).toBeNull();
  expect(accessScreenProblem({ ...split, title: "x".repeat(101) })).toBe("O título de destaque tem até 100 caracteres.");
  expect(accessScreenProblem({ ...split, title: "😀".repeat(100) })).toBeNull();
  expect(accessScreenProblem({ ...split, title: ` 　${"x".repeat(100)}\n\t` })).toBeNull();
  expect(accessScreenProblem({ ...split, description: "x".repeat(301) })).toBe("A descrição tem até 300 caracteres.");
  expect(accessScreenProblem({ ...split, background: "image" })).toBe("Envie a imagem do plano de fundo.");
  expect(accessScreenProblem({ ...split, background: "image" }, true)).toBeNull();
  expect(accessScreenProblem({ ...split, layout: "wide" as AccessScreen["layout"] })).toBe("Escolha um dos layouts da tela de acesso.");
});

it("na tela dividida, o lado visual leva o fundo na cor da marca e o formulário leva a logo e os links da plataforma", async () => {
  reply = context({ text_color: "white" });
  mount("/entrar");
  const main = await login();
  expect(frame()).toHaveAttribute("data-layout", "split");
  expect(frame()).toHaveAttribute("data-flipped", "false");
  expect(frame()).toHaveAttribute("data-text", "white");
  expect(visual()).toHaveAttribute("data-background", "grid");
  expect(visual()!.style.getPropertyValue("--access-color")).toBe("#1d4ed8");
  expect(screen.getByText("Aprenda com quem faz")).toBeVisible();
  expect(screen.getByText("Cursos práticos para a sua equipe.")).toBeVisible();
  const inside = within(main);
  expect(inside.getByRole("link", { name: "Escola, início" })).toHaveAttribute("href", "/entrar");
  const links = inside.getByRole("navigation", { name: "Links da plataforma" });
  expect(within(links).getByRole("link", { name: "Termos de uso" })).toHaveAttribute("href", "/termos");
  expect(within(links).getByRole("link", { name: "Privacidade" })).toHaveAttribute("href", "/privacidade");
  expect(within(links).getByRole("link", { name: "Central de ajuda" })).toHaveAttribute("href", "/ajuda");
  expect(document.querySelector("header.public-top")).toBeNull();
});

it.each(["split", "classic"] as const)("com a Central de ajuda desligada, o layout %s fica sem o link dela", async (layout) => {
  reply = context({ layout }, { modules: { help: false } });
  mount("/entrar");
  await login();
  expect(screen.getByRole("link", { name: "Termos de uso" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Central de ajuda" })).toBeNull();
});

it("com o portal ligado, a logo da tela de acesso leva ao catálogo", async () => {
  reply = context({}, { portal_enabled: true });
  mount("/entrar");
  expect(within(await login()).getByRole("link", { name: "Escola, início" })).toHaveAttribute("href", "/");
});

it.each([["classic", false], ["modern", true], ["split", true], ["full", true], ["floating", true]] as const)(
  "o layout %s tem lado visual: %s",
  async (layout, hasVisual) => {
    reply = context({ layout });
    mount("/entrar");
    await login();
    expect(frame()).toHaveAttribute("data-layout", layout);
    expect(!!visual()).toBe(hasVisual);
  },
);

it("inverter fica marcado na moldura", async () => {
  reply = context({ layout: "floating", flipped: true });
  mount("/entrar");
  await login();
  expect(frame()).toHaveAttribute("data-flipped", "true");
});

it("a descrição mantém as quebras de linha, e texto em branco não aparece", async () => {
  reply = context({ description: "Linha 1\nLinha 2" });
  mount("/entrar");
  await login();
  expect(document.querySelector(".access-visual-description")!.textContent).toBe("Linha 1\nLinha 2");
  cleanup();
  cache.clear();
  reply = context({ title: " \n  ", description: "" });
  mount("/entrar");
  await login();
  expect(visual()).not.toBeNull();
  expect(document.querySelector("p.access-visual-title")).toBeNull();
  expect(document.querySelector("p.access-visual-description")).toBeNull();
});

it("o Clássico mantém a tela de hoje: logo e Central de ajuda no topo, Termos e Privacidade no rodapé", async () => {
  reply = context({ layout: "classic" });
  mount("/entrar");
  const main = await login();
  expect(visual()).toBeNull();
  const top = document.querySelector<HTMLElement>("header.public-top")!;
  expect(within(top).getByRole("link", { name: "Escola, início" })).toHaveAttribute("href", "/entrar");
  expect(within(top).getByRole("link", { name: "Central de ajuda" })).toHaveAttribute("href", "/ajuda");
  const footer = document.querySelector<HTMLElement>(".public-layout > footer")!;
  expect(within(footer).getByRole("link", { name: "Termos de uso" })).toHaveAttribute("href", "/termos");
  expect(within(footer).getByRole("link", { name: "Privacidade" })).toHaveAttribute("href", "/privacidade");
  expect(main).toHaveClass("public-main");
  expect(main.querySelector(".access form")).not.toBeNull();
});

it("a logo exclusiva da tela de acesso substitui a de Plataforma e marca", async () => {
  reply = context({ logo_path: accessLogo, logo_ratio: 4 });
  mount("/entrar");
  expect(within(await login()).getByRole("img", { name: "Escola" }).getAttribute("src")).toMatch(new RegExp(`${accessLogo}$`));
  cleanup();
  cache.clear();
  reply = context();
  mount("/entrar");
  expect(within(await login()).getByRole("img", { name: "Escola" }).getAttribute("src")).toMatch(new RegExp(`${lightLogo}$`));
});

it("o fundo com imagem usa a URL pública do arquivo", async () => {
  reply = context({ background: "image", background_path: background });
  mount("/entrar");
  await login();
  expect(visual()).toHaveAttribute("data-background", "image");
  expect(visual()!.getAttribute("style")).toContain(storage + background);
});

it.each(["/cadastro", "/recuperar", "/redefinir-senha", "/confirmar-email", "/auth/callback?error_description=x", "/primeira-senha"])(
  "%s usa a mesma moldura, com o título no formulário",
  async (url) => {
    mount(url);
    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.closest(".access-screen[data-layout='split'] main")).not.toBeNull();
  },
);

it.each([["/primeira-senha", "Nova senha"], ["/redefinir-senha", "Senha"]])("%s usa a dica da senha do cadastro, fiel à regra do servidor", async (url, label) => {
  // A nova senha só abre com a sessão do link de recuperação.
  const session = { access_token: "a", refresh_token: "r", token_type: "bearer", expires_in: 3600,
    user: { id: "11111111-1111-4111-8111-111111111111", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-11-30" } } as Session;
  if (url === "/redefinir-senha") vi.spyOn(client().auth, "onAuthStateChange").mockImplementation((callback) => {
    queueMicrotask(() => void callback("PASSWORD_RECOVERY", session));
    return { data: { subscription: { id: "auth-test", callback: vi.fn(), unsubscribe: vi.fn() } } };
  });
  mount(url);
  expect(await screen.findByLabelText(label)).toHaveAccessibleDescription("12 ou mais caracteres, com maiúscula, minúscula, número e símbolo.");
  expect(screen.queryByText(/letras e números|A política do servidor também será verificada/)).not.toBeInTheDocument();
});

it("os documentos legais continuam na moldura pública", async () => {
  mount("/termos");
  await screen.findByRole("heading", { level: 1, name: "Termos de uso" });
  expect(document.querySelector(".public-layout")).not.toBeNull();
  expect(frame()).toBeNull();
});

it("enquanto o contexto não chega, só o carregando, sem o formulário nem a moldura", async () => {
  reply = "hang";
  mount("/entrar");
  expect(await screen.findByText("Carregando conteúdo…")).toBeInTheDocument();
  expect(screen.queryByLabelText("Email")).toBeNull();
  expect(frame()).toBeNull();
});

it("sem o contexto (falha do servidor), abre o Clássico com o formulário funcionando", async () => {
  reply = "fail";
  mount("/entrar");
  await login();
  expect(document.querySelector(".access-screen[data-layout='classic'] form")).not.toBeNull();
  await waitFor(() => expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled());
});

it("a prévia desenha a mesma tela sem o conteúdo principal da página", () => {
  render(
    <MemoryRouter>
      <AccessLayout screen={split} color="#1d4ed8" imageUrl={null} logo={<span>Logo</span>} preview>
        <h2>Entre na sua área de membros</h2>
      </AccessLayout>
    </MemoryRouter>,
  );
  expect(document.querySelector("main, #main")).toBeNull();
  expect(document.querySelector(".access-panel .access")).toHaveTextContent("Entre na sua área de membros");
});
