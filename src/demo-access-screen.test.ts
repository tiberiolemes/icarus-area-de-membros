import { beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  sessionStorage.clear();
  vi.resetModules();
});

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
