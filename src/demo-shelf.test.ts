import { beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  sessionStorage.clear();
  vi.resetModules();
});

// Visitante sem sessão, admin e aluno da demonstração no mesmo estado salvo da sessão.
async function demo() {
  const { transport, url } = await import("../demo/transport");
  const login = async (email: string, password: string) => (await (await transport(url + "/auth/v1/token", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }),
  })).json()).access_token as string;
  const call = (token?: string) => async <T = Record<string, unknown>>(name: string, args: Record<string, unknown> = {}) => (await transport(url + "/rest/v1/rpc/" + name, {
    method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(args),
  })).json() as Promise<T>;
  return { visitor: call(), admin: call(await login("admin@demo.icarus.test", "DemoAdmin123")), member: call(await login("aluno@demo.icarus.test", "DemoAluno123")) };
}
type Item = Record<string, unknown> & { id: string; name: string; github: { repo: string } | null };
type Shelf = { name: string; intro: string; github_due: boolean; categories: { id: string; name: string; item_count?: number }[]; items: Item[] };
const itemKeys = ["alternative_to", "category_id", "cost", "description", "featured", "getting_started", "github", "id", "kind", "level", "name",
  "preview_path", "requirements", "tested", "url", "uses"];
const off = { message: "Este recurso está desativado nesta plataforma.", code: "P0001" };

it("na demonstração, o visitante recebe as recusas do servidor e o aluno, a do módulo desligado", async () => {
  const { visitor, admin, member } = await demo();
  expect(await visitor("app_portal_shelf")).toEqual({ message: "Portal indisponível.", code: "P0001" });
  await admin("app_admin_save_portal", { p_enabled: true });
  expect(await visitor("app_portal_shelf")).toEqual({ message: "Prateleira indisponível.", code: "P0001" });
  expect(await member("app_shelf")).toEqual(off);
  // Como app_private.module_open: o admin é a equipe do módulo e lê com ele desligado.
  expect((await admin<Shelf>("app_shelf")).items).toHaveLength(2);
  expect((await visitor<{ shelf: boolean }>("app_portal_sitemap")).shelf).toBe(false);
  expect((await visitor("app_public_context")).shelf_name).toBeNull();
  expect((await admin<{ settings: Record<string, unknown> }>("app_bootstrap")).settings.shelf_name).toBe("Prateleira");
});

it("com o portal e o módulo ligados, visitante e aluno veem os dois publicados, sem o rascunho, com as chaves do servidor", async () => {
  const { visitor, admin, member } = await demo();
  await admin("app_admin_save_portal", { p_enabled: true });
  expect(await admin("app_admin_set_module", { p_key: "shelf", p_enabled: true })).toMatchObject({ shelf: true });
  const shelf = await visitor<Shelf>("app_portal_shelf");
  expect(Object.keys(shelf).sort()).toEqual(["categories", "github_due", "intro", "items", "name"]);
  expect(shelf).toMatchObject({ name: "Prateleira", intro: "", github_due: false });
  expect(shelf.items.map(({ name }) => name)).toEqual(["Organizador de tarefas (exemplo)", "Editor de rascunhos (exemplo)"]);
  for (const item of shelf.items) expect(Object.keys(item).sort()).toEqual(itemKeys);
  expect(shelf.items.map(({ github }) => github)).toEqual([{ repo: "exemplo/organizador", stars: 1240, pushed_at: "2026-11-20T12:00:00Z" }, null]);
  // A demonstração não consulta sites: nenhum item tem prévia.
  expect(shelf.items.map(({ preview_path }) => preview_path)).toEqual([null, null]);
  expect(shelf.categories.map(({ name }) => name)).toEqual(["Automação (exemplo)", "Escrita (exemplo)"]);
  expect(JSON.stringify(shelf)).not.toContain("Rascunho de indicação");
  expect(await member("app_shelf")).toEqual(shelf);
  expect((await visitor("app_public_context")).shelf_name).toBe("Prateleira");
  expect((await visitor<{ shelf: boolean }>("app_portal_sitemap")).shelf).toBe(true);
  // A Edge shelf responde sem GitHub, também para o visitante sem sessão.
  const { transport, url } = await import("../demo/transport");
  expect(await (await transport(url + "/functions/v1/shelf", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).json()).toEqual({ updated: 0 });
});

it("na demonstração, o estado salvo antes da Prateleira abre com os padrões", async () => {
  const { seed } = await import("../demo/fixtures");
  const saved = seed() as { installation: Record<string, unknown>; shelf?: unknown };
  delete saved.installation.shelf_name;
  delete saved.installation.shelf_intro;
  delete saved.shelf;
  sessionStorage.setItem("icarus-static-demo-data-v4", JSON.stringify(saved));
  vi.resetModules();
  const { admin } = await demo();
  expect((await admin<{ settings: Record<string, unknown> }>("app_bootstrap")).settings.shelf_name).toBe("Prateleira");
  expect(await admin<Shelf>("app_admin_shelf")).toMatchObject({ name: "Prateleira", intro: "", items: [{}, {}, {}] });
});

it("na demonstração, o painel grava como o banco, com as mesmas recusas", async () => {
  const { admin, member } = await demo();
  expect(await admin("app_admin_save_shelf", { p_name: " Ferramentas ", p_intro: " Indicações da equipe" })).toEqual({ name: "Ferramentas", intro: "Indicações da equipe" });
  expect((await admin<{ settings: Record<string, unknown> }>("app_bootstrap")).settings.shelf_name).toBe("Ferramentas");
  expect(await admin("app_admin_save_shelf", { p_name: "a".repeat(41), p_intro: "" })).toEqual({ message: "Informe o nome da página, com até 40 caracteres.", code: "P0001" });
  expect(await member("app_admin_save_shelf", { p_name: "X", p_intro: "" })).toEqual({ message: "Você não tem permissão para esta ação.", code: "42501" });

  const panel = await admin<Shelf>("app_admin_shelf");
  expect(panel.categories.map(({ name, item_count }) => [name, item_count])).toEqual([["Automação (exemplo)", 2], ["Escrita (exemplo)", 1]]);
  expect(panel.items.map(({ status }) => status)).toEqual(["published", "published", "draft"]);
  const [automation] = panel.categories;
  expect(await admin("app_admin_save_shelf_category", { p_id: null, p_name: " automação (EXEMPLO) " })).toEqual({ message: "Já existe uma categoria com esse nome.", code: "P0001" });
  const design = await admin<{ id: string; name: string }>("app_admin_save_shelf_category", { p_id: null, p_name: " Design " });
  expect(design.name).toBe("Design");
  expect(await admin("app_admin_delete_shelf_category", { p_id: automation.id })).toEqual({ message: "Esta categoria tem itens. Mude esses itens de categoria antes de excluir.", code: "P0001" });
  expect(await admin("app_admin_delete_shelf_category", { p_id: design.id })).toBeNull();

  const item = { name: "  Organizador  ", url: "https://github.com/dono/organizador.git", kind: "tool", category_id: automation.id, description: "Organiza tarefas",
    uses: [" Listar ", "", "Lembrar"], alternative_to: "", getting_started: "npm i -g organizador\r\norganizador hoje\n", level: "easy",
    requirements: ["Node 20", " "], cost: "free", tested: true, featured: false, status: "published" };
  for (const [changed, message] of [
    [{ ...item, url: "http://exemplo.com" }, "Informe o link do item, começando com https://, com até 500 caracteres."],
    [{ ...item, kind: "app2" }, "Escolha um dos tipos."],
    [{ ...item, uses: ["a", "b", "c", "d"] }, "Para que serve tem até 3 usos, com até 120 caracteres cada."],
    [{ ...item, extra: true }, "Campos não permitidos."],
    [{ ...item, tested: "sim" }, "Item inválido. Confira os campos."],
  ] as const) expect(await admin("app_admin_save_shelf_item", { p_id: null, p_item: changed })).toEqual({ message, code: "P0001" });
  const { id } = await admin<{ id: string }>("app_admin_save_shelf_item", { p_id: null, p_item: item });
  const outside = await admin<{ id: string }>("app_admin_save_shelf_item", { p_id: null, p_item: { ...item, name: "Fora", url: "https://exemplo.com.br/fora" } });
  const saved = (await admin<Shelf>("app_admin_shelf")).items;
  expect(saved.find((row) => row.id === id)).toMatchObject({ name: "Organizador", uses: ["Listar", "Lembrar"], requirements: ["Node 20"],
    getting_started: "npm i -g organizador\norganizador hoje", github: { repo: "dono/organizador", stars: null, pushed_at: null } });
  expect(saved.find((row) => row.id === outside.id)?.github).toBeNull();

  const ids = saved.map((row) => row.id);
  expect(await admin("app_admin_reorder_shelf", { p_ids: ids.slice(1) })).toEqual({ message: "A lista de itens mudou. Recarregue a página e tente de novo.", code: "P0001" });
  expect(await admin("app_admin_reorder_shelf", { p_ids: [...ids].reverse() })).toBeNull();
  expect((await admin<Shelf>("app_admin_shelf")).items.map((row) => row.id)).toEqual([...ids].reverse());
  expect(await admin("app_admin_delete_shelf_item", { p_id: id })).toBeNull();
  expect(await admin("app_admin_delete_shelf_item", { p_id: id })).toEqual({ message: "Item indisponível.", code: "P0001" });
});
