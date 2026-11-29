import { beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  sessionStorage.clear();
  vi.resetModules();
});

async function demo(email = "admin@demo.icarus.test", password = "DemoAdmin123") {
  const { transport, url } = await import("../demo/transport");
  const { access_token } = await (await transport(url + "/auth/v1/token", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }),
  })).json();
  return async <T>(name: string, args: Record<string, unknown> = {}) => (await transport(url + "/rest/v1/rpc/" + name, {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${access_token}` }, body: JSON.stringify(args),
  })).json() as Promise<T>;
}
type Settings = { brand_color: string; portal_enabled: boolean; portal_title: string; portal_subtitle: string };

it("na demonstração, o portal começa desligado, com a cor preta e o topo padrão", async () => {
  const admin = await demo();
  const context = await admin<Record<string, unknown>>("app_public_context");
  expect(context).toMatchObject({ brand_color: "#000000", portal_enabled: false });
  expect(context).not.toHaveProperty("portal_title");
  expect((await admin<{ settings: Settings }>("app_bootstrap")).settings)
    .toMatchObject({ brand_color: "#000000", portal_enabled: false, portal_title: "Cursos", portal_subtitle: "" });
});

it("na demonstração, a cor da marca e o topo do catálogo gravam com as recusas do servidor", async () => {
  const admin = await demo();
  expect(await admin("app_admin_save_brand_color", { p_color: " #1D4ED8 " })).toEqual({ brand_color: "#1d4ed8" });
  expect(await admin("app_admin_save_brand_color", { p_color: "#777777" }))
    .toMatchObject({ message: "Escolha uma cor mais escura. O texto branco precisa de contraste de pelo menos 4,5:1." });
  for (const color of ["azul", "#12345"])
    expect(await admin("app_admin_save_brand_color", { p_color: color })).toMatchObject({ message: "Use uma cor no formato #RRGGBB." });
  expect(await admin("app_admin_save_portal", { p_enabled: true })).toEqual({ enabled: true, title: "Cursos", subtitle: "" });
  expect(await admin("app_admin_save_portal", { p_title: "  Escola  " })).toEqual({ enabled: true, title: "Escola", subtitle: "" });
  for (const title of ["", "x".repeat(81)])
    expect(await admin("app_admin_save_portal", { p_title: title })).toMatchObject({ message: "Informe o título do topo, com até 80 caracteres." });
  expect(await admin("app_admin_save_portal", { p_subtitle: "y".repeat(201) })).toMatchObject({ message: "A frase do topo tem até 200 caracteres." });
  expect(await admin("app_admin_save_portal", {})).toEqual({ enabled: true, title: "Escola", subtitle: "" });
  expect(await admin("app_public_context")).toMatchObject({ brand_color: "#1d4ed8", portal_enabled: true });
  expect((await admin<{ settings: Settings }>("app_bootstrap")).settings).toMatchObject({ portal_title: "Escola" });
  vi.resetModules();
  const member = await demo("aluno@demo.icarus.test", "DemoAluno123");
  expect(await member("app_admin_save_portal", { p_enabled: false })).toMatchObject({ code: "42501" });
});
