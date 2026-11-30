import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
// useBootstrap pelo cache, para o teste ver o painel pedir o bootstrap de novo depois de salvar o nome. Sem o módulo
// original: ele importa modules.tsx, que ficaria preso ao useBootstrap verdadeiro.
vi.mock("./auth", async () => {
  const { useQuery } = await import("@tanstack/react-query");
  const { rpc } = await import("./api");
  return {
    useAuth: () => ({ session: { user: { id: "admin" } } }),
    useBootstrap: () => useQuery({ queryKey: ["bootstrap", "admin"], queryFn: () => rpc("app_bootstrap") }),
  };
});
import { cache } from "./api";
import { AdminShelf } from "./pages/admin-shelf";
import { articles } from "./pages/help-content";
import { helpPathFor } from "./pages/help-paths";
import type { AdminShelfData } from "./shelf";

const automation = "c0000000-0000-4000-8000-000000000001", writing = "c0000000-0000-4000-8000-000000000002";
const A = "a0000000-0000-4000-8000-00000000000a", B = "b0000000-0000-4000-8000-00000000000b", created = "d0000000-0000-4000-8000-00000000000d";
type Item = AdminShelfData["items"][number];
const itemA: Item = {
  id: A, name: "A", url: "https://github.com/dono/a", kind: "tool", category_id: automation, description: "Faz A", uses: ["Listar", "Lembrar"],
  alternative_to: "", getting_started: "", level: "easy", requirements: ["Node 20"], cost: "free", tested: true, featured: true,
  github: { repo: "dono/a", stars: null, pushed_at: null }, preview_path: null, status: "published",
};
const itemB: Item = {
  id: B, name: "B", url: "https://exemplo.com.br/b", kind: "app", category_id: null, description: "Faz B", uses: [], alternative_to: "",
  getting_started: "", level: "medium", requirements: [], cost: "paid", tested: false, featured: false, github: null, preview_path: null, status: "draft",
};
let shelf: AdminShelfData, shelfOn: boolean, refuse: Record<string, string>, hold: Partial<Record<string, Promise<void>>>;
let calls: { name: string; body: Record<string, unknown> }[];

beforeEach(() => {
  shelfOn = true;
  refuse = {};
  hold = {};
  calls = [];
  // O banco já manda as categorias em ordem; aqui ao contrário, para o painel provar que ordena pelo pt-BR.
  shelf = { name: "Ferramentas", intro: "", items: [{ ...itemA }, { ...itemB }],
    categories: [{ id: writing, name: "Escrita", item_count: 0 }, { id: automation, name: "Automação", item_count: 1 }] };
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const name = String(input).split("/").at(-1)!, body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    calls.push({ name, body });
    if (hold[name]) await hold[name];
    if (refuse[name]) return Response.json({ message: refuse[name], code: "P0001" }, { status: 400 });
    switch (name) {
      case "app_bootstrap":
        return Response.json({ profile: { id: "admin", role: "admin", full_name: "Admin" }, plans: [], settings: { modules: { shelf: shelfOn }, shelf_name: shelf.name } });
      case "app_admin_shelf": return Response.json(shelf);
      case "app_admin_reorder_shelf":
        shelf.items.sort((left, right) => body.p_ids.indexOf(left.id) - body.p_ids.indexOf(right.id));
        return Response.json(null);
      case "app_admin_save_shelf_item":
        if (body.p_id === null) shelf.items.push({ ...body.p_item, id: created, github: null });
        return Response.json({ id: body.p_id ?? created });
      default: return Response.json(null);
    }
  }));
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => {
  cleanup();
  cache.clear();
  vi.unstubAllGlobals();
});

function Location() {
  return <output data-testid="location">{useLocation().pathname}</output>;
}
function show(path: string) {
  return render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/admin/prateleira/:item?" element={<AdminShelf />} /></Routes>
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const sent = (name: string) => calls.filter((call) => call.name === name).map(({ body }) => body);
const count = (name: string) => sent(name).length;
const row = (name: string) => screen.getByText(name, { selector: "strong" }).closest("li")!;
const handle = (name: string) => screen.getByRole("img", { name: `Arrastar ${name}` });
// O jsdom não tem DataTransfer: um objeto com o que o arraste usa.
function transfer() {
  const data = new Map<string, string>();
  return { setData: (type: string, value: string) => void data.set(type, value), getData: (type: string) => data.get(type) ?? "", effectAllowed: "all", dropEffect: "none" };
}
function drag(from: string, to: string) {
  const dataTransfer = transfer();
  fireEvent.dragStart(handle(from), { dataTransfer });
  fireEvent.dragOver(row(to), { dataTransfer });
  fireEvent.drop(row(to), { dataTransfer });
  fireEvent.dragEnd(handle(from), { dataTransfer });
}

it("a lista mostra o nome, as ações e os itens com tipo, categoria, estado e selos", async () => {
  const { container } = show("/admin/prateleira");
  expect(await screen.findByRole("heading", { level: 1, name: "Ferramentas" })).toBeInTheDocument();
  // A alça e as setas de 44 px vêm de admin-content.css, escopado na classe.
  expect(container.querySelector(".admin-settings.admin-content [data-tour='admin-shelf']")).not.toBeNull();
  expect(screen.getByText("Cadastre as ferramentas e os repositórios que você indica, organize as categorias e escolha a ordem da página.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Novo item" })).toHaveAttribute("href", "/admin/prateleira/novo");
  expect(await screen.findByRole("link", { name: "Ver a página" })).toHaveAttribute("href", "/app/prateleira");
  expect(within(row("A")).getByText("Ferramenta · Automação · Publicado")).toBeInTheDocument();
  expect(within(row("A")).getByText("Testado por mim")).toBeInTheDocument();
  expect(within(row("A")).getByText("Comece por estas")).toBeInTheDocument();
  expect(within(row("A")).getByRole("link", { name: "Editar A" })).toHaveAttribute("href", `/admin/prateleira/${A}`);
  expect(within(row("B")).getByText("App · Sem categoria · Rascunho")).toBeInTheDocument();
  expect(within(row("B")).queryByText("Testado por mim")).toBeNull();
  expect(screen.queryByText(/Arraste pela alça/)).toBeNull();
});

it("com o módulo desligado, a lista não leva à página, que só abre com ele ligado", async () => {
  shelfOn = false;
  show("/admin/prateleira");
  expect(await screen.findByRole("heading", { level: 1, name: "Ferramentas" })).toBeInTheDocument();
  await waitFor(() => expect(cache.getQueryState(["bootstrap", "admin"])?.status).toBe("success"));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.getByRole("link", { name: "Novo item" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Ver a página" })).toBeNull();
});

it("salvar nome e frase grava aparado, avisa e pede o menu de novo", async () => {
  const invalidate = vi.spyOn(cache, "invalidateQueries");
  show("/admin/prateleira");
  const intro = await screen.findByRole("textbox", { name: "Frase de apresentação" });
  expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue("Ferramentas");
  expect(screen.getByRole("textbox", { name: "Nome" })).not.toHaveAttribute("maxlength");
  await waitFor(() => expect(count("app_bootstrap")).toBe(1));
  fireEvent.input(intro, { target: { value: " Indicações " } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar nome e frase" }));
  expect(await screen.findByText("Nome e frase salvos.")).toBeInTheDocument();
  expect(sent("app_admin_save_shelf")).toEqual([{ p_name: "Ferramentas", p_intro: "Indicações" }]);
  await waitFor(() => expect(count("app_bootstrap")).toBe(2));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["app_public_context"] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["app_shelf"] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["app_portal_shelf"] });
});

it("Reordenar mostra as alças, e arrastar ou Subir grava a lista inteira na nova ordem", async () => {
  show("/admin/prateleira");
  fireEvent.click(await screen.findByRole("button", { name: "Reordenar" }));
  expect(screen.getByText("Arraste pela alça ou use Subir e Descer para mudar a ordem.")).toBeInTheDocument();
  expect(handle("A")).toHaveAttribute("draggable", "true");
  expect(handle("B")).toHaveAttribute("draggable", "true");
  expect(screen.getByRole("button", { name: "Subir A" })).toBeDisabled();
  drag("B", "A");
  await waitFor(() => expect(sent("app_admin_reorder_shelf")).toEqual([{ p_ids: [B, A] }]));
  await waitFor(() => expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("B"));
  fireEvent.click(screen.getByRole("button", { name: "Subir A" }));
  await waitFor(() => expect(sent("app_admin_reorder_shelf")).toEqual([{ p_ids: [B, A] }, { p_ids: [A, B] }]));
  await waitFor(() => expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("A"));
});

it("Subir também grava pelo mesmo caminho", async () => {
  show("/admin/prateleira");
  fireEvent.click(await screen.findByRole("button", { name: "Reordenar" }));
  fireEvent.click(screen.getByRole("button", { name: "Subir B" }));
  await waitFor(() => expect(sent("app_admin_reorder_shelf")).toEqual([{ p_ids: [B, A] }]));
});

it("recusa da nova ordem mostra o aviso e pede a lista de novo", async () => {
  show("/admin/prateleira");
  fireEvent.click(await screen.findByRole("button", { name: "Reordenar" }));
  refuse.app_admin_reorder_shelf = "A lista de itens mudou. Recarregue a página e tente de novo.";
  const before = count("app_admin_shelf");
  drag("B", "A");
  expect(await screen.findByRole("alert")).toHaveTextContent("A nova ordem não foi salva. A lista de itens mudou. Recarregue a página e tente de novo.");
  await waitFor(() => expect(count("app_admin_shelf")).toBeGreaterThan(before));
  expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("A");
});

it("Categorias em ordem alfabética: contagem, exclusão só sem itens, criar e renomear", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  show("/admin/prateleira");
  const section = await screen.findByRole("region", { name: "Categorias" });
  expect(within(section).getByText("As categorias viram o filtro da página, em ordem alfabética. Só dá para excluir categoria sem itens.")).toBeInTheDocument();
  const names = within(section).getAllByRole("listitem").map((item) => item.querySelector("strong")?.textContent);
  expect(names).toEqual(["Automação", "Escrita"]);
  const automationRow = within(section).getByText("Automação", { selector: "strong" }).closest("li")!;
  const writingRow = within(section).getByText("Escrita", { selector: "strong" }).closest("li")!;
  expect(within(automationRow).getByText("1 item")).toBeInTheDocument();
  expect(within(automationRow).queryByRole("button", { name: /^Excluir/ })).toBeNull();
  expect(within(writingRow).getByText("Nenhum item")).toBeInTheDocument();

  fireEvent.click(within(writingRow).getByRole("button", { name: "Excluir Escrita" }));
  expect(confirm).toHaveBeenCalledWith("Excluir a categoria Escrita?");
  await waitFor(() => expect(sent("app_admin_delete_shelf_category")).toEqual([{ p_id: writing }]));

  fireEvent.input(within(section).getByRole("textbox", { name: "Nova categoria" }), { target: { value: "Design" } });
  fireEvent.click(within(section).getByRole("button", { name: "Adicionar categoria" }));
  expect(await within(section).findByText("Categoria criada.")).toBeInTheDocument();
  expect(sent("app_admin_save_shelf_category")).toEqual([{ p_id: null, p_name: "Design" }]);
  expect(within(section).getByRole("textbox", { name: "Nova categoria" })).toHaveValue("");

  fireEvent.click(within(automationRow).getByRole("button", { name: "Renomear Automação" }));
  const dialog = await screen.findByRole("dialog", { name: "Renomear categoria" });
  const field = within(dialog).getByRole("textbox", { name: "Nome da categoria" });
  expect(field).toHaveValue("Automação");
  fireEvent.input(field, { target: { value: "Automações" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Salvar categoria" }));
  expect(await screen.findByText("Categoria salva.")).toBeInTheDocument();
  expect(sent("app_admin_save_shelf_category").at(-1)).toEqual({ p_id: automation, p_name: "Automações" });
});

it("recusa ao renomear ou excluir categoria pede a lista de novo", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  show("/admin/prateleira");
  const section = await screen.findByRole("region", { name: "Categorias" });
  const categoryRow = (name: string) => within(section).getByText(name, { selector: "strong" }).closest("li")!;

  refuse.app_admin_save_shelf_category = "Já existe uma categoria com esse nome.";
  let before = count("app_admin_shelf");
  fireEvent.click(within(categoryRow("Automação")).getByRole("button", { name: "Renomear Automação" }));
  const dialog = await screen.findByRole("dialog", { name: "Renomear categoria" });
  fireEvent.input(within(dialog).getByRole("textbox", { name: "Nome da categoria" }), { target: { value: "Escrita" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Salvar categoria" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Já existe uma categoria com esse nome.");
  await waitFor(() => expect(count("app_admin_shelf")).toBeGreaterThan(before));
  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Renomear categoria" })).toBeNull());

  refuse.app_admin_delete_shelf_category = "Esta categoria tem itens. Mude esses itens de categoria antes de excluir.";
  before = count("app_admin_shelf");
  fireEvent.click(within(categoryRow("Escrita")).getByRole("button", { name: "Excluir Escrita" }));
  expect(await within(categoryRow("Escrita")).findByRole("alert")).toHaveTextContent("Esta categoria tem itens.");
  await waitFor(() => expect(count("app_admin_shelf")).toBeGreaterThan(before));
});

it("recusa ao excluir categoria que outra aba acabou de usar continua na linha, com o foco nela, depois da lista nova", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  show("/admin/prateleira");
  const section = await screen.findByRole("region", { name: "Categorias" });
  const categoryRow = () => within(section).getByText("Escrita", { selector: "strong" }).closest("li")!;
  // Outra aba pôs um item em Escrita: a próxima leitura já vem com 1 item, e o banco recusa a exclusão.
  shelf.categories = shelf.categories.map((category) => category.id === writing ? { ...category, item_count: 1 } : category);
  refuse.app_admin_delete_shelf_category = "Esta categoria tem itens. Mude esses itens de categoria antes de excluir.";
  const button = within(categoryRow()).getByRole("button", { name: "Excluir Escrita" });
  button.focus();
  fireEvent.click(button);
  expect(await within(categoryRow()).findByText("1 item")).toBeInTheDocument();
  expect(within(categoryRow()).queryByRole("button", { name: "Excluir Escrita" })).toBeNull();
  expect(within(categoryRow()).getByRole("alert")).toHaveTextContent("Esta categoria tem itens. Mude esses itens de categoria antes de excluir.");
  await waitFor(() => expect(categoryRow().contains(document.activeElement)).toBe(true));
  expect(document.activeElement).not.toBe(document.body);
});

it("Excluir item tira o item da lista na hora, antes da leitura nova, sem passar por Item indisponível.", async () => {
  show(`/admin/prateleira/${A}`);
  expect(await screen.findByRole("heading", { level: 1, name: "Editar item" })).toBeInTheDocument();
  // A leitura nova da lista fica presa: a lista que aparece é a do cache.
  let release!: () => void;
  hold.app_admin_shelf = new Promise((resolve) => { release = resolve; });
  const unavailable = vi.fn();
  // Pelos nós acrescentados: um quadro curto com o aviso some antes de o observador rodar.
  const observer = new MutationObserver((records) => {
    if (records.some(({ addedNodes }) => [...addedNodes].some((node) => node.textContent?.includes("Item indisponível.")))) unavailable();
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  try {
    fireEvent.click(screen.getByRole("button", { name: "Excluir item" }));
    const dialog = await screen.findByRole("dialog", { name: "Excluir item" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Excluir item" }));
    const items = await screen.findByRole("region", { name: "Itens" });
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/admin\/prateleira$/);
    expect(within(items).getAllByRole("listitem").map((item) => item.querySelector("strong")?.textContent)).toEqual(["B"]);
    expect(unavailable).not.toHaveBeenCalled();
  } finally { observer.disconnect(); release(); }
});

it("Novo item manda as 14 chaves e abre o item cadastrado", async () => {
  show("/admin/prateleira/novo");
  expect(await screen.findByRole("heading", { level: 1, name: "Novo item" })).toBeInTheDocument();
  expect(screen.getByText("Preencha a indicação e escolha se ela já aparece na página.")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Estado" })).toHaveValue("draft");
  expect(screen.getByRole("combobox", { name: "Nível" })).toHaveValue("easy");
  expect(screen.getByRole("combobox", { name: "Custo" })).toHaveValue("free");
  const categories = within(screen.getByRole("combobox", { name: "Categoria" })).getAllByRole("option").map((option) => option.textContent);
  expect(categories).toEqual(["Sem categoria", "Automação", "Escrita"]);
  expect(screen.getByRole("group", { name: "Para que serve" })).toBeInTheDocument();
  const type = (label: string, value: string) => fireEvent.input(screen.getByLabelText(label), { target: { value } });
  type("Nome", "Organizador");
  type("Link", "https://github.com/dono/organizador");
  fireEvent.change(screen.getByRole("combobox", { name: "Tipo" }), { target: { value: "tool" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Categoria" }), { target: { value: automation } });
  type("Descrição de uma linha", "Organiza tarefas");
  type("Uso 1", "Listar");
  type("Uso 2", "Lembrar");
  type("Como começar", "npm i -g organizador\norganizador hoje");
  type("Requisitos", "Node 20, Conta no GitHub");
  fireEvent.click(screen.getByRole("checkbox", { name: "Testado por mim" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
  await waitFor(() => expect(sent("app_admin_save_shelf_item")).toEqual([{ p_id: null, p_item: {
    name: "Organizador", url: "https://github.com/dono/organizador", kind: "tool", category_id: automation, description: "Organiza tarefas",
    uses: ["Listar", "Lembrar"], alternative_to: "", getting_started: "npm i -g organizador\norganizador hoje", level: "easy",
    requirements: ["Node 20", "Conta no GitHub"], cost: "free", tested: true, featured: false, status: "draft",
  } }]));
  expect(await screen.findByText("Item cadastrado.")).toBeInTheDocument();
  expect(screen.getByTestId("location")).toHaveTextContent(`/admin/prateleira/${created}`);
  expect(screen.getByRole("heading", { level: 1, name: "Editar item" })).toBeInTheDocument();
});

it("o editor abre o item preenchido, mantém o digitado na recusa e exclui com confirmação", async () => {
  show(`/admin/prateleira/${A}`);
  expect(await screen.findByRole("heading", { level: 1, name: "Editar item" })).toBeInTheDocument();
  expect(screen.getByLabelText("Nome")).toHaveValue("A");
  expect(screen.getByLabelText("Link")).toHaveValue("https://github.com/dono/a");
  expect(screen.getByLabelText("Link")).not.toHaveAttribute("maxlength");
  expect(screen.getByRole("combobox", { name: "Categoria" })).toHaveValue(automation);
  expect(screen.getByLabelText("Uso 1")).toHaveValue("Listar");
  expect(screen.getByLabelText("Uso 2")).toHaveValue("Lembrar");
  expect(screen.getByLabelText("Uso 3")).toHaveValue("");
  expect(screen.getByLabelText("Requisitos")).toHaveValue("Node 20");
  expect(screen.getByRole("checkbox", { name: "Testado por mim" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Comece por estas" })).toBeChecked();
  expect(screen.getByRole("combobox", { name: "Estado" })).toHaveValue("published");

  refuse.app_admin_save_shelf_item = "Informe o link do item, começando com https://, com até 500 caracteres.";
  fireEvent.input(screen.getByLabelText("Link"), { target: { value: "http://exemplo.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Informe o link do item, começando com https://, com até 500 caracteres.");
  expect(screen.getByLabelText("Link")).toHaveValue("http://exemplo.com");
  expect(sent("app_admin_save_shelf_item")[0]).toMatchObject({ p_id: A, p_item: { url: "http://exemplo.com", featured: true, tested: true, status: "published" } });

  fireEvent.click(screen.getByRole("button", { name: "Excluir item" }));
  const dialog = await screen.findByRole("dialog", { name: "Excluir item" });
  expect(dialog).toHaveTextContent("O item sai do painel e da página. Esta ação não pode ser desfeita.");
  fireEvent.click(within(dialog).getByRole("button", { name: "Excluir item" }));
  await waitFor(() => expect(sent("app_admin_delete_shelf_item")).toEqual([{ p_id: A }]));
  await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent(/^\/admin\/prateleira$/));
});

it("endereço que não é de um item da lista mostra Item indisponível.", async () => {
  show("/admin/prateleira/abc");
  expect(await screen.findByText("Item indisponível.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Voltar" })).toHaveAttribute("href", "/admin/prateleira");
  cleanup();
  show("/admin/prateleira/e0000000-0000-4000-8000-00000000000e");
  expect(await screen.findByText("Item indisponível.")).toBeInTheDocument();
});

it("o painel abre o artigo Montar a Prateleira", () => {
  expect(helpPathFor("/admin/prateleira")).toBe("/ajuda/administracao-prateleira");
  expect(helpPathFor(`/admin/prateleira/${A}`)).toBe("/ajuda/administracao-prateleira");
  expect(articles.find(({ slug }) => slug === "administracao-prateleira")).toMatchObject({
    title: "Montar a Prateleira", category: "conteudo", related: ["modulos", "portal-publico"],
  });
});
