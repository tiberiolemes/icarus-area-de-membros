import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
import { cache, client } from "./api";
import { AuthProvider } from "./auth";
import { dropPortalStatic, seedPortalData } from "./portal-data";
import { articles } from "./pages/help-content";
import { helpPathFor } from "./pages/help-paths";
import { MemberShelf, PortalShelf } from "./pages/shelf";
import { githubImage, verificationPrompt, type Shelf, type ShelfItem } from "./shelf";
import { RouteFocus } from "./ui";

const organizer: ShelfItem = {
  id: "item-a", name: "Organizador", url: "https://github.com/dono/organizador", kind: "tool", category_id: "cat-automacao",
  description: "Organiza as tarefas do dia.", uses: ["Listar", "Lembrar"], alternative_to: "Planilhas",
  getting_started: "npm i -g organizador\norganizador hoje", level: "easy", requirements: ["Node 20"], cost: "free", tested: true, featured: true,
  github: { repo: "dono/organizador", stars: 1240, pushed_at: "2026-11-20T12:00:00Z" }, preview_path: null,
};
const editor: ShelfItem = {
  id: "item-b", name: "Editor", url: "https://exemplo.com.br/editor", kind: "app", category_id: "cat-escrita", description: "Escreve rascunhos.",
  uses: [], alternative_to: "", getting_started: "", level: "medium", requirements: [], cost: "freemium", tested: false, featured: false, github: null,
  preview_path: null,
};
const robot: ShelfItem = {
  id: "item-c", name: "Robô", url: "https://exemplo.com.br/robo", kind: "tool", category_id: "cat-automacao", description: "Roda rotinas sozinho.",
  uses: [], alternative_to: "", getting_started: "", level: "advanced", requirements: [], cost: "free", tested: false, featured: false, github: null,
  preview_path: null,
};
const shelf = (items = [organizer, editor, robot]): Shelf => ({
  name: "Ferramentas", intro: "Indicações da equipe", github_due: false,
  categories: [{ id: "cat-escrita", name: "Escrita" }, { id: "cat-automacao", name: "Automação" }], items,
});
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const context = { name: "Escola", registration_enabled: false, modules: { shelf: true }, shelf_name: "Ferramentas" };

let portal = true;
function shelfFetch(reply: () => Response = () => json(shelf()), edge: () => Response = () => json({ updated: 0 })) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: "membro-1", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() });
    const name = url.split(/\/rpc\/|\/functions\/v1\//)[1] ?? url, args = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ name, args });
    if (name === "app_public_context") return json({ ...context, portal_enabled: portal });
    if (name === "app_shelf" || name === "app_portal_shelf") return reply();
    if (name === "shelf") return edge();
    return json({});
  }));
  return calls;
}
const due = () => json({ ...shelf(), github_due: true });
const named = (calls: { name: string }[], name: string) => calls.filter((call) => call.name === name).length;
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
function Location() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
}
function mountMember(url = "/app/prateleira") {
  return render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={[url]}>
    <main id="main"><RouteFocus name="Escola" /><Routes><Route path="/app/prateleira" element={<MemberShelf />} /></Routes></main>
    <Location />
  </MemoryRouter></QueryClientProvider>);
}
function mountVisitor(url = "/prateleira") {
  return render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={[url]}><AuthProvider><Routes>
    <Route path="/prateleira" element={<PortalShelf />} />
    <Route path="/app/*" element={<Location />} />
  </Routes></AuthProvider></MemoryRouter></QueryClientProvider>);
}
/** Nomes dos cartões na ordem da página. */
const names = (root: HTMLElement = document.body) => within(root).queryAllByRole("article").map((item) => within(item).getByRole("heading", { level: 3 }).textContent);
const location = () => screen.getByTestId("location").textContent;
function clipboard(writeText: (text: string) => Promise<void>) {
  const spy = vi.fn(writeText);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: spy } });
  return spy;
}

// Cada teste parte do cache e do armazenamento vazios; nada da página fica entre um teste e outro. O relógio anda 1 hora
// por teste, mais que os 10 minutos da marca da Edge shelf (no módulo da página) somados ao que um teste avança.
let clock = Date.parse("2026-11-30T12:00:00Z");
beforeEach(() => {
  cache.clear(); localStorage.clear(); sessionStorage.clear(); portal = true;
  vi.stubGlobal("scrollTo", vi.fn());
  vi.setSystemTime(clock += 60 * 60_000);
});
afterEach(() => { cleanup(); cache.clear(); dropPortalStatic(); vi.unstubAllGlobals(); vi.useRealTimers(); Reflect.deleteProperty(navigator, "clipboard"); });

describe("página do membro", () => {
  it("mostra o nome, a frase, o contador e as seções na ordem do DTO", async () => {
    shelfFetch();
    mountMember();
    expect(await screen.findByRole("heading", { level: 1, name: "Ferramentas" })).toBeInTheDocument();
    await waitFor(() => expect(document.title.startsWith("Ferramentas · ")).toBe(true));
    expect(screen.getByText("Indicações da equipe")).toBeInTheDocument();
    expect(screen.getByText("Mostrando 3 de 3")).toHaveAttribute("role", "status");
    const featured = screen.getByRole("region", { name: "Comece por estas" });
    expect(names(featured)).toEqual(["Organizador"]);
    expect(names(screen.getByRole("region", { name: "Outras indicações" }))).toEqual(["Editor", "Robô"]);
  });

  it("o cartão do GitHub traz selo, imagem, repositório, blocos, metadados e o link em nova aba", async () => {
    shelfFetch();
    mountMember();
    const item = await screen.findByRole("article", { name: "Organizador" });
    for (const text of ["Automação", "Ferramenta", "Testado por mim", "dono/organizador", "Alternativa a Planilhas", "Listar", "Lembrar"])
      expect(within(item).getByText(text)).toBeInTheDocument();
    const image = item.querySelector("img")!;
    expect(image).toHaveAttribute("src", githubImage("dono/organizador"));
    expect(image).toHaveAttribute("alt", "");
    expect(item.querySelector("pre")!.textContent).toBe("npm i -g organizador\norganizador hoje");
    expect([...item.querySelectorAll("ul.shelf-tags > li")].map((tag) => tag.textContent)).toEqual(["Fácil", "Node 20"]);
    expect(within(item).getByText("Grátis · 1,2 mil estrelas · Última atualização em 20 de nov. de 2026")).toBeInTheDocument();
    const open = within(item).getByRole("link", { name: "Abrir Organizador, em nova aba" });
    expect(open).toHaveAttribute("href", organizer.url);
    expect(open).toHaveAttribute("target", "_blank");
    expect(open.getAttribute("rel")).toContain("noopener");
  });

  it("o cartão fora do GitHub mostra a prévia do site guardada no Storage, no mesmo quadro, e ela sai se não carregar", async () => {
    const path = "shelf/0123456789abcdef-01234567.webp";
    // O robô traz um caminho de outro prefixo do bucket: não vira imagem.
    shelfFetch(() => json(shelf([organizer, { ...editor, preview_path: path }, { ...robot, preview_path: "logo/light-11111111-1111-4111-8111-111111111111.png" }])));
    mountMember();
    const item = await screen.findByRole("article", { name: "Editor" });
    const image = item.querySelector("img.shelf-thumb")!;
    expect(image).toHaveAttribute("src", `http://127.0.0.1:58521/storage/v1/object/public/icarus-brand/${path}`);
    for (const [name, value] of [["alt", ""], ["loading", "lazy"], ["width", "1200"], ["height", "600"]]) expect(image).toHaveAttribute(name, value);
    expect(item.querySelector(".shelf-repo")).toBeNull();
    expect(screen.getByRole("article", { name: "Robô" }).querySelector("img")).toBeNull();
    fireEvent.error(image);
    expect(item.querySelector("img")).toBeNull();
  });

  it("a imagem que falhou não esconde a prévia nova do mesmo item", async () => {
    const first = "shelf/0123456789abcdef-01234567.png", next = "shelf/fedcba9876543210-76543210.png";
    let current = first;
    shelfFetch(() => json(shelf([organizer, { ...editor, preview_path: current }, robot])));
    mountMember();
    const item = await screen.findByRole("article", { name: "Editor" });
    fireEvent.error(item.querySelector("img")!);
    expect(item.querySelector("img")).toBeNull();
    current = next;
    await act(() => cache.invalidateQueries());
    await waitFor(() => expect(screen.getByRole("article", { name: "Editor" }).querySelector("img")).toHaveAttribute("src", expect.stringContaining(next)));
  });

  it("o cartão fora do GitHub fica sem imagem, repositório e estrelas", async () => {
    shelfFetch();
    mountMember();
    const item = await screen.findByRole("article", { name: "Editor" });
    expect(item.querySelector("img")).toBeNull();
    expect(item.querySelector(".shelf-repo")).toBeNull();
    expect(item.querySelector(".shelf-meta")).toHaveTextContent(/^Freemium$/);
    expect(within(item).queryByText(/estrela/)).toBeNull();
  });

  it("as categorias do filtro vêm em ordem alfabética, e a escolhida vai para o endereço e tira a seção do topo", async () => {
    shelfFetch();
    mountMember();
    const category = await screen.findByRole("combobox", { name: "Filtrar por categoria" });
    expect(within(category).getAllByRole("option").map((option) => option.textContent)).toEqual(["Todas as categorias", "Automação", "Escrita"]);
    fireEvent.change(category, { target: { value: "Escrita" } });
    await waitFor(() => expect(location()).toBe("/app/prateleira?categoria=Escrita"));
    expect(screen.getByText("Mostrando 1 de 3")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Comece por estas" })).toBeNull();
    expect(names(screen.getByRole("region", { name: "Indicações" }))).toEqual(["Editor"]);
  });

  it.each([
    ["Sem custo", () => fireEvent.click(screen.getByRole("checkbox", { name: "Sem custo" })), ["Organizador", "Robô"], "?gratis=1"],
    ["Só os testados", () => fireEvent.click(screen.getByRole("checkbox", { name: "Só os testados" })), ["Organizador"], "?testados=1"],
    ["o nível Avançado", () => fireEvent.change(screen.getByRole("combobox", { name: "Filtrar por nível" }), { target: { value: "advanced" } }), ["Robô"], "?nivel=advanced"],
    ["a busca sem acento", () => {
      fireEvent.change(screen.getByRole("searchbox", { name: "Buscar itens" }), { target: { value: "automacao" } });
      fireEvent.submit(screen.getByRole("search", { name: "Buscar itens" }));
    }, ["Organizador", "Robô"], "?q=automacao"],
  ])("%s filtra os itens sem recarregar a página", async (_, apply, expected, search) => {
    shelfFetch();
    mountMember();
    await screen.findByRole("heading", { level: 1, name: "Ferramentas" });
    apply();
    await waitFor(() => expect(location()).toBe("/app/prateleira" + search));
    expect(names()).toEqual(expected);
    expect(screen.getByText(`Mostrando ${expected.length} de 3`)).toBeInTheDocument();
  });

  // O Safari não foca a caixa de seleção no clique: o foco fica no body, e a página não pode voltar ao título nem ao topo.
  it.each(["Sem custo", "Só os testados"])("%s clicado sem foco na caixa não leva o foco ao título nem rola ao topo", async (name) => {
    shelfFetch();
    mountMember();
    const title = await screen.findByRole("heading", { level: 1, name: "Ferramentas" });
    await waitFor(() => expect(title).toHaveFocus());
    title.blur();
    const scroll = vi.mocked(window.scrollTo);
    scroll.mockClear();
    fireEvent.click(screen.getByRole("checkbox", { name }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name })).toBeChecked());
    await settle();
    expect(title).not.toHaveFocus();
    expect(scroll).not.toHaveBeenCalled();
  });

  it("busca sem resultado oferece Limpar filtros, que volta ao endereço sem parâmetros", async () => {
    shelfFetch();
    mountMember("/app/prateleira?q=zzz&gratis=1");
    expect(await screen.findByText("Nenhum item corresponde à busca e aos filtros.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    await waitFor(() => expect(location()).toBe("/app/prateleira"));
    expect(screen.getByText("Mostrando 3 de 3")).toBeInTheDocument();
  });

  it("tipo e nível fora da lista valem como todos", async () => {
    shelfFetch();
    mountMember("/app/prateleira?tipo=xyz&nivel=facil");
    await screen.findByRole("heading", { level: 1, name: "Ferramentas" });
    expect(names()).toEqual(["Organizador", "Editor", "Robô"]);
    expect(screen.getByRole("combobox", { name: "Filtrar por tipo" })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Filtrar por nível" })).toHaveValue("");
  });

  it("copia o link e o pedido de verificação e confirma no cartão", async () => {
    const writeText = clipboard(async () => {});
    shelfFetch();
    mountMember();
    const item = await screen.findByRole("article", { name: "Organizador" });
    fireEvent.click(within(item).getByRole("button", { name: "Copiar link de Organizador" }));
    await waitFor(() => expect(within(item).getByRole("status")).toHaveTextContent("Link copiado."));
    expect(writeText).toHaveBeenLastCalledWith(organizer.url);
    fireEvent.click(within(item).getByRole("button", { name: "Copiar pedido de verificação para a sua IA sobre Organizador" }));
    await waitFor(() => expect(within(item).getByRole("status")).toHaveTextContent("Pedido copiado. Cole na sua IA."));
    expect(writeText).toHaveBeenLastCalledWith(verificationPrompt(organizer));
  });

  it("com a área de transferência bloqueada, mostra a falha e nunca a confirmação", async () => {
    clipboard(async () => { throw new DOMException("Write permission denied.", "NotAllowedError"); });
    shelfFetch();
    mountMember();
    const item = await screen.findByRole("article", { name: "Organizador" });
    fireEvent.click(within(item).getByRole("button", { name: "Copiar link de Organizador" }));
    expect(await within(item).findByRole("alert")).toHaveTextContent("Não foi possível copiar agora. Confira a permissão da área de transferência do navegador.");
    expect(within(item).getByRole("status")).toHaveTextContent(/^$/);
  });

  it("a imagem que não carrega sai do cartão", async () => {
    shelfFetch();
    mountMember();
    const item = await screen.findByRole("article", { name: "Organizador" });
    fireEvent.error(item.querySelector("img")!);
    expect(item.querySelector("img")).toBeNull();
  });

  it("sem itens publicados, diz que a página ainda está vazia", async () => {
    shelfFetch(() => json(shelf([])));
    mountMember();
    expect(await screen.findByText("Nenhum item publicado ainda.")).toBeInTheDocument();
    expect(screen.queryAllByRole("article")).toEqual([]);
  });

  it("a ajuda da tela é o artigo da Prateleira, que some com o módulo", () => {
    expect(helpPathFor("/app/prateleira")).toBe("/ajuda/prateleira");
    expect(articles.find(({ slug }) => slug === "prateleira")).toMatchObject({ module: "shelf", category: "cursos-e-aulas" });
  });
});

describe("estrelas e data do GitHub", () => {
  it("com item vencido, montar chama a Edge shelf uma vez, e sem dado novo não pede a Prateleira de novo", async () => {
    const calls = shelfFetch(due);
    mountMember();
    await screen.findByRole("heading", { level: 1, name: "Ferramentas" });
    await waitFor(() => expect(named(calls, "shelf")).toBe(1));
    await settle();
    expect(calls.find(({ name }) => name === "shelf")?.args).toEqual({});
    expect([named(calls, "shelf"), named(calls, "app_shelf")]).toEqual([1, 1]);
  });

  it("sem item vencido, não chama a Edge", async () => {
    const calls = shelfFetch();
    mountMember();
    await screen.findByRole("heading", { level: 1, name: "Ferramentas" });
    await settle();
    expect(named(calls, "shelf")).toBe(0);
  });

  it("com dado novo, pede a Prateleira de novo", async () => {
    const calls = shelfFetch(due, () => json({ updated: 1 }));
    mountMember();
    await waitFor(() => expect(named(calls, "app_shelf")).toBe(2));
    await settle();
    expect(named(calls, "shelf")).toBe(1);
  });

  it("com a Edge recusando, a página continua igual e sem alerta", async () => {
    const calls = shelfFetch(due, () => json({ error: { code: "SERVICE_UNAVAILABLE", message: "Serviço indisponível. Tente novamente." } }, 503));
    mountMember();
    await waitFor(() => expect(named(calls, "shelf")).toBe(1));
    await settle();
    expect(screen.getByRole("heading", { level: 1, name: "Ferramentas" })).toBeInTheDocument();
    expect(screen.getByText("Mostrando 3 de 3")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(named(calls, "app_shelf")).toBe(1);
  });

  it("com a Edge respondendo corpo nulo, a página continua igual, sem rejeição solta", async () => {
    const rejections: unknown[] = [], listen = (reason: unknown) => { rejections.push(reason); };
    process.on("unhandledRejection", listen);
    try {
      const calls = shelfFetch(due, () => json(null));
      mountMember();
      await waitFor(() => expect(named(calls, "shelf")).toBe(1));
      await settle();
      expect(screen.getByText("Mostrando 3 de 3")).toBeInTheDocument();
      expect(named(calls, "app_shelf")).toBe(1);
      expect(rejections).toEqual([]);
    } finally { process.off("unhandledRejection", listen); }
  });

  it("montar de novo antes de 10 minutos não chama, e depois de 10 minutos chama", async () => {
    const calls = shelfFetch(due);
    mountMember();
    await waitFor(() => expect(named(calls, "shelf")).toBe(1));
    for (const [elapsed, expected] of [[9 * 60_000 + 59_000, 1], [10 * 60_000 + 1_000, 2]]) {
      cleanup(); cache.clear();
      vi.setSystemTime(clock + elapsed);
      mountMember();
      await screen.findByRole("heading", { level: 1, name: "Ferramentas" });
      await settle();
      expect(named(calls, "shelf")).toBe(expected);
    }
  });

  it("na página do visitante, dado novo pede a Prateleira do portal de novo", async () => {
    const calls = shelfFetch(due, () => json({ updated: 2 }));
    mountVisitor();
    await waitFor(() => expect(named(calls, "app_portal_shelf")).toBe(2));
    expect(named(calls, "shelf")).toBe(1);
  });
});

describe("página do visitante", () => {
  it("lê a Prateleira do portal e marca o nome no cabeçalho", async () => {
    const calls = shelfFetch();
    mountVisitor();
    expect(await screen.findByRole("heading", { level: 1, name: "Ferramentas" })).toBeInTheDocument();
    expect(calls.filter(({ name }) => name === "app_portal_shelf").map(({ args }) => args)).toEqual([{}]);
    const nav = screen.getByRole("navigation", { name: "Seções do portal" });
    expect(within(nav).getByRole("link", { name: "Ferramentas" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Cursos" })).not.toHaveAttribute("aria-current");
  });

  it("com a Prateleira recusada, mostra Página não encontrada", async () => {
    shelfFetch(() => json({ code: "P0001", message: "Prateleira indisponível." }, 400));
    mountVisitor();
    expect(await screen.findByRole("heading", { level: 1, name: "Página não encontrada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver todos os cursos" })).toHaveAttribute("href", "/");
  });

  it("com o portal desligado, vai para a página do membro", async () => {
    portal = false;
    const calls = shelfFetch();
    mountVisitor("/prateleira?q=git");
    await waitFor(() => expect(location()).toBe("/app/prateleira?q=git"));
    expect(calls.map(({ name }) => name)).not.toContain("app_portal_shelf");
  });

  it("com sessão, vai para a página do membro", async () => {
    shelfFetch();
    const token = [btoa('{"alg":"HS256"}'), btoa(JSON.stringify({ sub: "membro-1", exp: Math.floor(Date.now() / 1000) + 3600 })), btoa("assinatura")]
      .map((part) => part.replace(/=/g, "")).join(".");
    await client().auth.setSession({ access_token: token, refresh_token: "sintetico" });
    mountVisitor();
    await waitFor(() => expect(location()).toBe("/app/prateleira"));
    await act(async () => { await client().auth.signOut({ scope: "local" }); });
  });

  it("com o conteúdo estático e o cache semeado, o primeiro render já é a página, sem nova chamada", async () => {
    const calls = shelfFetch();
    document.body.insertAdjacentHTML("afterbegin", '<div id="portal-static"><h1>Ferramentas</h1></div><script type="application/json" id="portal-data"></script>');
    document.getElementById("portal-data")!.textContent = JSON.stringify({ queries: [
      [["app_public_context", {}], { ...context, portal_enabled: true }], [["app_portal_shelf", {}], shelf()]] });
    seedPortalData(document, cache);
    mountVisitor();
    expect(screen.getByRole("heading", { level: 1, name: "Ferramentas" })).toBeInTheDocument();
    expect(document.getElementById("portal-static")).toBeNull();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(calls.map(({ name }) => name)).not.toContain("app_portal_shelf");
  });
});
