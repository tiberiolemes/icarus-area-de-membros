import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
  vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "0x4AAAAAAA-teste");
});
// Só o widget da Cloudflare é substituído: ele devolve o token num campo oculto (vazio enquanto o desafio não resolve), e a
// leitura do token é a real.
const turnstile = vi.hoisted(() => ({ token: "token-do-desafio", reset: vi.fn() }));
vi.mock("./captcha", async (importOriginal) => ({
  ...await importOriginal<typeof import("./captcha")>(),
  Captcha: () => <input type="hidden" name="captcha_token" value={turnstile.token} data-testid="turnstile" readOnly />,
  resetCaptcha: turnstile.reset,
}));
import { cache, client } from "./api";
import { AuthProvider } from "./auth";
import { Access } from "./pages/access";
import { settleMs } from "./ui";

const open = { registration_enabled: true, legal_ready: true, legal_versions: [{ id: "v-termos", kind: "terms" }, { id: "v-privacidade", kind: "privacy" }] };
let context: Record<string, unknown>;

function mount() {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).includes("app_public_context")) return Response.json({ name: "Escola", plans: [], ...context });
    throw new Error("Endpoint fora da fixture");
  }));
  const signUp = vi.spyOn(client().auth, "signUp").mockResolvedValue({ data: { user: null, session: null }, error: null });
  render(
    <QueryClientProvider client={cache}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/cadastro" element={<Access mode="register" />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>,
  );
  return signUp;
}

async function fillData(email = "ana@exemplo.com") {
  fireEvent.change(await screen.findByLabelText("Nome completo"), { target: { value: "Ana Exemplo" } });
  fireEvent.change(screen.getByLabelText("Telefone (opcional)"), { target: { value: "11 99999-0000" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
}

const next = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

/** Continuar e esperar a etapa 2; o relógio pula a trava do clique duplo, que vale também para o Continuar. */
async function advance() {
  next();
  expect(await screen.findByText("Etapa 2 de 2")).toBeVisible();
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + settleMs);
}

function fillPassword() {
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "SenhaFicticia123!" } });
  fireEvent.click(screen.getByRole("checkbox", { name: /Li e aceito/ }));
}

function expectData() {
  expect(screen.getByLabelText("Nome completo")).toHaveValue("Ana Exemplo");
  expect(screen.getByLabelText("Telefone (opcional)")).toHaveValue("11 99999-0000");
  expect(screen.getByLabelText("Email")).toHaveValue("ana@exemplo.com");
}

beforeEach(() => {
  context = open;
  turnstile.token = "token-do-desafio";
  turnstile.reset.mockClear();
  window.history.replaceState(null, "", "/cadastro?returnTo=%2Fapp%2Fcursos");
  cache.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  cache.clear();
});

it("etapa 1 pede nome, email e telefone e só avança com eles válidos", async () => {
  mount();
  expect(await screen.findByText("Etapa 1 de 2")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Seus dados" })).toBeVisible();
  for (const label of ["Nome completo", "Telefone (opcional)", "Email"]) expect(screen.getByLabelText(label)).toBeVisible();
  expect(screen.getByLabelText("Senha")).not.toBeVisible();
  expect(screen.getByText("Já tem conta?")).toBeVisible();
  expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/entrar?returnTo=%2Fapp%2Fcursos");

  next();
  // Só os dois obrigatórios da etapa 1 acusam erro; os campos da etapa 2 ficam fora da conferência.
  expect(await screen.findAllByText("Preencha este campo.")).toHaveLength(2);
  expect(screen.getByText("Etapa 1 de 2")).toBeVisible();

  fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: "Ana Exemplo" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "x" } });
  next();
  expect(await screen.findByText("Informe um email válido.")).toBeVisible();
  expect(screen.queryByText("Preencha este campo.")).not.toBeInTheDocument();
  expect(screen.getByText("Etapa 1 de 2")).toBeVisible();

  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ana@exemplo.com" } });
  next();
  expect(await screen.findByText("Etapa 2 de 2")).toBeVisible();
  const title = screen.getByRole("heading", { name: "Sua senha" });
  await waitFor(() => expect(title).toHaveFocus());
  expect(title).toHaveAccessibleDescription("Etapa 2 de 2");
  expect(screen.getByLabelText("Nome completo")).not.toBeVisible();
  expect(screen.getByLabelText("Senha")).toBeVisible();
  expect(screen.queryByText("Já tem conta?")).not.toBeInTheDocument();
});

it("Enter na etapa 1 age como Continuar", async () => {
  const signUp = mount();
  await fillData();
  const form = screen.getByLabelText("Email").closest("form")!;
  // O Enter num campo de texto aciona o primeiro botão de envio do formulário (envio implícito do HTML); o jsdom não tem a tecla.
  const enter = () => form.querySelector<HTMLButtonElement>('button[type="submit"], button:not([type]), input[type="submit"]')!;
  expect(enter()).toHaveTextContent("Continuar");
  fireEvent.click(enter());
  expect(await screen.findByText("Etapa 2 de 2")).toBeVisible();
  expect(enter()).toHaveTextContent("Criar conta");
  expect(signUp).not.toHaveBeenCalled();
});

it("Voltar e o voltar do navegador preservam o que foi digitado", async () => {
  mount();
  await fillData();
  await advance();
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "SenhaFicticia123!" } });
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(await screen.findByText("Etapa 1 de 2")).toBeVisible();
  await waitFor(() => expect(screen.getByRole("heading", { name: "Seus dados" })).toHaveFocus());
  expectData();

  await advance();
  expect(screen.getByLabelText("Senha")).toHaveValue("SenhaFicticia123!");
  window.history.back();
  expect(await screen.findByText("Etapa 1 de 2")).toBeVisible();
  expectData();
});

it("depois do Continuar, sair por um link nas duas etapas avisa que o que foi digitado se perde", async () => {
  mount();
  await fillData();
  await advance();
  const confirm = vi.fn(() => false);
  vi.stubGlobal("confirm", confirm);
  const legal = screen.getByRole("checkbox", { name: /Li e aceito/ }).closest("label")!;
  fireEvent.click(within(legal).getByRole("link", { name: "Termos de uso" }));
  expect(confirm).toHaveBeenCalledOnce();
  expect(screen.getByText("Etapa 2 de 2")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(await screen.findByText("Etapa 1 de 2")).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "Entrar" }));
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Etapa 1 de 2")).toBeVisible();
  expectData();
});

it("o Turnstile só aparece na etapa 2", async () => {
  mount();
  await fillData();
  expect(screen.queryByTestId("turnstile")).not.toBeInTheDocument();
  await advance();
  expect(screen.getByTestId("turnstile")).toBeInTheDocument();
});

it("Criar conta envia todos os campos", async () => {
  const signUp = mount();
  await fillData();
  await advance();
  // O gerenciador de senhas associa a senha nova ao email da etapa 1.
  const username = document.querySelector('input[autocomplete="username"]');
  expect(username).toHaveValue("ana@exemplo.com");
  expect(screen.getByLabelText("Senha").closest("fieldset")).toContainElement(username as HTMLElement);
  fillPassword();
  fireEvent.click(screen.getByRole("checkbox", { name: /marketing/ }));
  fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
  expect(await screen.findByRole("heading", { name: "Confira seu email" })).toBeVisible();
  expect(signUp).toHaveBeenCalledOnce();
  expect(signUp).toHaveBeenCalledWith({
    email: "ana@exemplo.com",
    password: "SenhaFicticia123!",
    options: {
      data: { full_name: "Ana Exemplo", phone: "11 99999-0000", legal_version_ids: ["v-termos", "v-privacidade"], marketing_opt_in: true },
      captchaToken: "token-do-desafio",
      emailRedirectTo: location.origin + "/auth/callback?returnTo=%2Fapp%2Fcursos",
    },
  });
});

const authError = (code: string, status = 400) => ({ data: { user: null, session: null },
  error: Object.assign(new Error("Auth error"), { name: "AuthApiError", status, code }) }) as never;

// O voltar do histórico chega antes ou depois do quadro em que o Form foca o aviso; sob carga, a segunda ordem acontece.
it.each([
  ["email_address_invalid", "Confira o endereço de email.", 0],
  ["email_address_invalid", "Confira o endereço de email.", 50],
  ["user_already_exists", "Não foi possível concluir o acesso.", 0],
  ["email_exists", "Não foi possível concluir o acesso.", 0],
])("erro de email (%s) volta à etapa 1 com o aviso \"%s\" (voltar do histórico em %i ms)", async (code, message, delay) => {
  const go = history.go.bind(history);
  vi.spyOn(history, "go").mockImplementation((n) => void setTimeout(() => go(n), delay));
  const signUp = mount();
  signUp.mockResolvedValue(authError(code, 422));
  await fillData();
  await advance();
  fillPassword();
  fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
  expect(await screen.findByText("Etapa 1 de 2")).toBeVisible();
  // O aviso só aparece depois da volta, que apaga o do envio anterior.
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(message);
  expect(alert).toBeVisible();
  await waitFor(() => expect(alert).toHaveFocus());
  expect(screen.getByLabelText("Email")).toBeVisible();
  expectData();
});

it("erro de senha fraca fica na etapa 2 com o aviso, sem apagar o resto", async () => {
  const signUp = mount();
  signUp.mockResolvedValue({ data: { user: null, session: null },
    error: Object.assign(new Error("Password is too weak"), { name: "AuthApiError", status: 422, code: "weak_password" }) } as never);
  await fillData();
  await advance();
  fillPassword();
  fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("A senha não atende aos requisitos de segurança.");
  expect(screen.getByText("Etapa 2 de 2")).toBeVisible();
  expect(screen.getByLabelText("Senha")).toBeVisible();
  expect(screen.getByRole("checkbox", { name: /Li e aceito/ })).toBeChecked();
  expectData();
  // Voltar leva à etapa 1 sem o aviso da senha, que lá não está à vista.
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(await screen.findByText("Etapa 1 de 2")).toBeVisible();
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
});

it("voltar pelo navegador com o envio pendente e erro de email fica no cadastro, na etapa 1", async () => {
  // Uma entrada antes do cadastro que não é ele: um voltar a mais sairia da tela.
  window.history.replaceState(null, "", "/outra");
  window.history.pushState(null, "", "/cadastro?returnTo=%2Fapp%2Fcursos");
  const signUp = mount();
  let answer!: (value: unknown) => void;
  signUp.mockReturnValue(new Promise((resolve) => { answer = resolve; }) as never);
  await fillData();
  await advance();
  fillPassword();
  fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
  window.history.back();
  await waitFor(() => expect(screen.getByRole("heading", { name: "Seus dados" })).toHaveFocus());
  await act(async () => answer(authError("email_address_invalid")));
  expect(await screen.findByRole("alert")).toHaveTextContent("Confira o endereço de email.");
  expect(window.location.pathname).toBe("/cadastro");
  expect(screen.getByText("Etapa 1 de 2")).toBeVisible();
  expectData();
});

it("o avançar do navegador não mostra a etapa 2 com a etapa 1 inválida", async () => {
  mount();
  await fillData();
  await advance();
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(await screen.findByText("Etapa 1 de 2")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "x" } });
  window.history.forward();
  await waitFor(() => expect(screen.getByText("Informe um email válido.")).toBeVisible());
  expect(screen.getByText("Etapa 1 de 2")).toBeVisible();
  expect(screen.getByLabelText("Email")).toBeVisible();
});

it("Criar conta antes de o desafio resolver avisa sem apagar a senha nem reiniciar o desafio", async () => {
  turnstile.token = "";
  const signUp = mount();
  await fillData();
  await advance();
  fillPassword();
  fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Conclua a verificação de segurança e tente novamente.");
  expect(screen.getByLabelText("Senha")).toHaveValue("SenhaFicticia123!");
  expect(turnstile.reset).not.toHaveBeenCalled();
  expect(signUp).not.toHaveBeenCalled();
  expect(screen.getByText("Etapa 2 de 2")).toBeVisible();
});

it("o avançar do navegador leva ao gerenciador de senhas o email editado na etapa 1", async () => {
  mount();
  await fillData();
  await advance();
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(await screen.findByText("Etapa 1 de 2")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "bia@exemplo.com" } });
  window.history.forward();
  expect(await screen.findByText("Etapa 2 de 2")).toBeVisible();
  await waitFor(() => expect(document.querySelector('input[autocomplete="username"]')).toHaveValue("bia@exemplo.com"));
});

it.each([
  ["cadastro fechado", { ...open, registration_enabled: false }, "O cadastro está indisponível nesta instalação."],
  ["documentos legais não publicados", { ...open, legal_ready: false }, /Os documentos legais ainda não foram publicados/],
])("%s mostra só o aviso, sem etapas", async (_, closed, notice) => {
  context = closed;
  mount();
  expect(await screen.findByText(notice)).toBeVisible();
  expect(screen.queryByText(/Etapa \d de 2/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Continuar" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Voltar para entrar" })).toHaveAttribute("href", "/entrar?returnTo=%2Fapp%2Fcursos");
});

it("dica da senha curta e fiel à regra do servidor", async () => {
  mount();
  await fillData();
  await advance();
  expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription("12 ou mais caracteres, com maiúscula, minúscula, número e símbolo.");
  expect(screen.queryByText(/A política do servidor também será verificada/)).not.toBeInTheDocument();
});

it("nome e telefone no mesmo grupo, antes do email", async () => {
  mount();
  const name = await screen.findByLabelText("Nome completo");
  const pair = name.closest("div.signup-pair");
  expect(pair).toContainElement(screen.getByLabelText("Telefone (opcional)"));
  const email = screen.getByLabelText("Email");
  expect(pair).not.toContainElement(email);
  expect(pair!.compareDocumentPosition(email) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
