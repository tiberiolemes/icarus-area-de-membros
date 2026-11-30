import { File as NodeFile } from "node:buffer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  sessionStorage.clear();
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

const standard = { layout: "split", flipped: false, title: "", description: "", text_color: "white", background: "default",
  background_path: null, logo_path: null, logo_ratio: null };

async function context() {
  const { transport, url } = await import("../demo/transport");
  return (await transport(url + "/rest/v1/rpc/app_public_context", {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}",
  })).json() as Promise<Record<string, unknown>>;
}

it("na demonstração, a tela de acesso nasce na tela dividida com os padrões", async () => {
  expect((await context()).access_screen).toEqual(standard);
});

it("na demonstração, o estado salvo antes da tela de acesso abre com os padrões", async () => {
  const { seed } = await import("../demo/fixtures");
  const saved = seed() as { installation: Record<string, unknown> };
  delete saved.installation.access_screen;
  sessionStorage.setItem("icarus-static-demo-data-v4", JSON.stringify(saved));
  vi.resetModules();
  expect((await context()).access_screen).toEqual(standard);
});

async function save(settings: unknown, { email = "admin@demo.icarus.test", password = "DemoAdmin123", file = false } = {}) {
  const { transport, url } = await import("../demo/transport");
  const { access_token } = await (await transport(url + "/auth/v1/token", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }),
  })).json();
  // Corpo já codificado, como o navegador envia: o FormData do jsdom não atravessa o Request do Node com arquivo.
  const part = (name: string, value: string, extra = "") => `--parte\r\nContent-Disposition: form-data; name="${name}"${extra}\r\n\r\n${value}\r\n`;
  const body = part("kind", "access-screen") + part("settings", JSON.stringify(settings))
    + (file ? part("background", "PNG", '; filename="fundo.png"\r\nContent-Type: image/png') : "") + "--parte--\r\n";
  const response = await transport(url + "/functions/v1/upload", {
    method: "POST", headers: { authorization: `Bearer ${access_token}`, "content-type": "multipart/form-data; boundary=parte" }, body,
  });
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}
const { logo_ratio: _ratio, ...settings } = standard;

it("na demonstração, o admin grava a tela de acesso inteira e o contexto passa a trazê-la", async () => {
  const saved = { ...standard, layout: "floating", flipped: true, title: "Boas-vindas", description: "Linha 1\nLinha 2", background: "grid" };
  const result = await save({ ...settings, layout: "floating", flipped: true, title: "  Boas-vindas\n", description: "Linha 1\nLinha 2 ", background: "grid", background_path: "access/background-00000000-0000-4000-8000-000000000001.png" });
  expect(result).toEqual({ status: 200, body: { access_screen: saved } });
  expect((await context()).access_screen).toEqual(saved);
});

it("na demonstração, a tela de acesso tem as recusas do banco e não muda nada", async () => {
  for (const [changed, message] of [
    [{ ...settings, title: "a".repeat(101) }, "O título de destaque tem até 100 caracteres."],
    [{ ...settings, layout: "wide" }, "Escolha um dos layouts da tela de acesso."],
    [{ ...settings, extra: true }, "Campos não permitidos."],
    [{ ...settings, flipped: "sim" }, "Personalização da tela de acesso inválida."],
    [{ layout: "split" }, "Personalização da tela de acesso inválida."],
    [[], "Personalização da tela de acesso inválida."],
    [{ ...settings, background: "image" }, "Envie a imagem do plano de fundo."],
    [{ ...settings, logo_path: "access/logo-00000000-0000-4000-8000-000000000001.png" }, "Imagem indisponível. Envie o arquivo novamente."],
  ] as const) expect(await save(changed)).toEqual({ status: 400, body: { message, code: "P0001" } });
  expect((await context()).access_screen).toEqual(standard);
});

it("na demonstração, a tela de acesso com arquivo exige a instalação e o membro não grava", async () => {
  // O Request do Node monta o arquivo da parte com o File global, que o jsdom troca pelo dele.
  vi.stubGlobal("File", NodeFile);
  expect(await save({ ...settings, background: "image" }, { file: true }))
    .toEqual({ status: 501, body: { message: "Esta operação exige uma instalação do Icarus.", code: "P0001" } });
  expect(await save({ ...settings, layout: "floating" }, { email: "aluno@demo.icarus.test", password: "DemoAluno123" }))
    .toEqual({ status: 403, body: { message: "Você não tem permissão para esta ação.", code: "42501" } });
  expect((await context()).access_screen).toEqual(standard);
});
