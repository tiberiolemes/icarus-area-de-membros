import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
import { cache, client } from "./api";
import type { PortalCard, PortalCatalog } from "./api";
import { AuthProvider } from "./auth";
import { courseLessonPath, publicCoursePath, publicLessonPath } from "./course-paths";
import { dropPortalStatic, memberPath, seedPortalData } from "./portal-data";
import { PortalHome, PortalLesson, PortalRoute } from "./pages/portal";

const card = (slug: string, fields: Partial<PortalCard> = {}): PortalCard => ({
  slug, title: `Curso ${slug}`, summary: `Resumo de ${slug}`, cover_id: null, cover_focus: "50% 50%",
  module_count: 2, lesson_count: 12, duration_seconds: 12_000, rating: null, ...fields,
});
const catalog = (items: PortalCard[], fields: Partial<PortalCatalog> = {}): PortalCatalog => ({
  title: "Cursos de gestão", subtitle: "Aprenda no seu ritmo.", items, total: items.length, page: 1, page_size: 20, ...fields,
});
const home = { p_query: "", p_page: 1, p_sort: "recent" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

let registration = false, portal: boolean | undefined = true, contextGate = Promise.resolve(), shelf: Record<string, unknown> = {};
function portalFetch(reply: (args: Record<string, unknown>) => Response = () => json(catalog([card("estrategia"), card("vendas")]))) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: "membro-1", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() });
    const name = url.split("/rpc/")[1] ?? url, args = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ name, args });
    if (name === "app_public_context") {
      await contextGate;
      return json({ name: "Escola", registration_enabled: registration, portal_enabled: portal, ...shelf });
    }
    if (name.startsWith("app_portal_")) return reply(args);
    return json({});
  }));
  return calls;
}
function Location() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
}
function mount(url = "/", page = <PortalHome />) {
  return render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={[url]}><AuthProvider><Routes>
    <Route path="/" element={page} />
    <Route path="/cursos/:curso/:modulo/:aula" element={page} />
    <Route path="/app/*" element={<Location />} />
  </Routes></AuthProvider></MemoryRouter></QueryClientProvider>);
}
function island(queries: unknown) {
  const doc = document.implementation.createHTMLDocument("");
  doc.body.innerHTML = `<div id="portal-static"></div><div id="root"></div><script type="application/json" id="portal-data"></script>`;
  doc.getElementById("portal-data")!.textContent = typeof queries === "string" ? queries : JSON.stringify({ queries });
  return doc;
}

beforeEach(() => {
  cache.clear(); localStorage.clear(); sessionStorage.clear(); registration = false; portal = true; contextGate = Promise.resolve(); shelf = {};
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => { cleanup(); cache.clear(); dropPortalStatic(); vi.unstubAllGlobals(); });

describe("ilha de dados do portal", () => {
  it("grava só as chaves do portal e ignora JSON inválido", () => {
    const data = catalog([card("estrategia")]), seeded = new QueryClient();
    seedPortalData(island([[["app_portal_catalog", home], data], [["app_bootstrap"], { profile: { role: "admin" } }]]), seeded);
    expect(seeded.getQueryData(["app_portal_catalog", home])).toEqual(data);
    expect(seeded.getQueryData(["app_bootstrap"])).toBeUndefined();
    const broken = new QueryClient();
    expect(() => seedPortalData(island("{nada"), broken)).not.toThrow();
    expect(broken.getQueryCache().getAll()).toHaveLength(0);
  });

  it("monta os endereços públicos e o da área de membros", () => {
    expect(publicCoursePath("gestão")).toBe("/cursos/gest%C3%A3o");
    expect(publicLessonPath("curso", "modulo", "aula 1")).toBe("/cursos/curso/modulo/~aula%201");
    expect(courseLessonPath("curso", "modulo", "aula")).toBe("/app" + publicLessonPath("curso", "modulo", "aula"));
    expect(memberPath("/")).toBe("/app/cursos");
    expect(memberPath("/cursos/a")).toBe("/app/cursos/a");
    expect(memberPath("/cursos/a/b/~id")).toBe("/app/cursos/a/b/~id");
  });
});

describe("catálogo do visitante", () => {
  it("mostra o topo, os cursos e o acesso, e busca sem filtros de andamento", async () => {
    const calls = portalFetch();
    mount();
    expect(await screen.findByRole("heading", { level: 1, name: "Cursos de gestão" })).toBeInTheDocument();
    expect(screen.getByText("Aprenda no seu ritmo.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Curso estrategia/ })).toHaveAttribute("href", "/cursos/estrategia");
    expect(screen.getByRole("link", { name: /Curso vendas/ })).toHaveAttribute("href", "/cursos/vendas");
    expect(screen.getAllByText("2 módulos · 12 aulas · 3 h 20 min", { selector: "p.portal-meta" })).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/entrar?returnTo=%2Fapp%2Fcursos");
    await waitFor(() => expect(calls.some((call) => call.name === "app_public_context")).toBe(true));
    expect(screen.queryByRole("link", { name: "Criar conta" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Central de ajuda" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Filtrar cursos" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Em andamento|Concluídos|Restritos/ })).not.toBeInTheDocument();
    expect(calls.filter((call) => call.name === "app_portal_catalog").map((call) => call.args)).toEqual([home]);

    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar cursos" }), { target: { value: "estr" } });
    fireEvent.submit(screen.getByRole("search", { name: "Buscar cursos" }));
    await waitFor(() => expect(calls.at(-1)).toEqual({ name: "app_portal_catalog", args: { p_query: "estr", p_page: 1, p_sort: "recent" } }));
    fireEvent.change(screen.getByRole("combobox", { name: "Ordenar cursos" }), { target: { value: "title" } });
    await waitFor(() => expect(calls.at(-1)?.args).toEqual({ p_query: "estr", p_page: 1, p_sort: "title" }));
  });

  it("mostra Criar conta só com o cadastro aberto", async () => {
    registration = true;
    portalFetch();
    mount();
    expect(await screen.findByRole("link", { name: "Criar conta" })).toHaveAttribute("href", "/cadastro?returnTo=%2Fapp%2Fcursos");
  });

  it("com a Prateleira ligada, o topo traz as seções do portal entre a marca e o acesso", async () => {
    shelf = { modules: { shelf: true }, shelf_name: "Ferramentas" };
    portalFetch();
    mount();
    const nav = await screen.findByRole("navigation", { name: "Seções do portal" });
    expect(nav.previousElementSibling).toHaveClass("portal-brand");
    expect(nav.nextElementSibling).toHaveClass("portal-actions");
    const courses = within(nav).getByRole("link", { name: "Cursos" });
    expect(courses).toHaveAttribute("href", "/");
    expect(courses).toHaveAttribute("aria-current", "page");
    const page = within(nav).getByRole("link", { name: "Ferramentas" });
    expect(page).toHaveAttribute("href", "/prateleira");
    expect(page).not.toHaveAttribute("aria-current");
  });

  it("com a Prateleira desligada, o topo fica sem as seções do portal", async () => {
    shelf = { modules: {}, shelf_name: null };
    portalFetch();
    mount();
    expect(await screen.findByRole("heading", { level: 1, name: "Cursos de gestão" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Acesso" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Seções do portal" })).not.toBeInTheDocument();
  });

  it("corta a busca em 200 caracteres e normaliza página e ordem como a Edge", async () => {
    const calls = portalFetch();
    mount(`/?q=${"a".repeat(205)}&page=0&ordem=progress`);
    await screen.findByRole("heading", { level: 1, name: "Cursos de gestão" });
    expect(calls.find((call) => call.name === "app_portal_catalog")?.args).toEqual({ p_query: "a".repeat(200), p_page: 1, p_sort: "recent" });
  });

  it("troca a capa que não carrega pela capa tipográfica", async () => {
    portalFetch(() => json(catalog([card("estrategia", { cover_id: "11111111-1111-4111-8111-111111111111", cover_focus: "20% 80%" })])));
    const { container } = mount();
    await screen.findByRole("heading", { level: 1, name: "Cursos de gestão" });
    const image = container.querySelector("img.portal-cover")!;
    expect(image).toHaveAttribute("src", "/portal-arquivos/capa/estrategia/11111111-1111-4111-8111-111111111111");
    expect(image).toHaveStyle({ objectPosition: "20% 80%" });
    fireEvent.error(image);
    expect(container.querySelector("img.portal-cover")).toBeNull();
    expect(container.querySelector(".portal-cover-type")).toHaveTextContent("Curso estrategia");
  });

  it("com o conteúdo estático e o cache semeado, o primeiro render já é o catálogo, sem nova chamada", async () => {
    const calls = portalFetch();
    document.body.insertAdjacentHTML("afterbegin", '<div id="portal-static"><h1>Cursos de gestão</h1></div><script type="application/json" id="portal-data"></script>');
    document.getElementById("portal-data")!.textContent = JSON.stringify({ queries: [
      [["app_public_context", {}], { name: "Escola", registration_enabled: false, portal_enabled: true }], [["app_portal_catalog", home], catalog([card("estrategia")])]] });
    seedPortalData(document, cache);
    mount();
    expect(screen.getByRole("heading", { level: 1, name: "Cursos de gestão" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Curso estrategia/ })).toBeInTheDocument();
    expect(document.getElementById("portal-static")).toBeNull();
    expect(document.getElementById("portal-data")).toBeNull();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(calls.map((call) => call.name)).not.toContain("app_portal_catalog");
    expect(calls.map((call) => call.name)).not.toContain("app_public_context");
  });
});

describe("rota pública", () => {
  it.each([
    ["/?q=estr", "/app/cursos?q=estr", <PortalHome />],
    ["/cursos/a/b/~id", "/app/cursos/a/b/~id", <PortalRoute name="app_portal_lesson" args={{ p_id: "id" }}>{() => <h1>Aula</h1>}</PortalRoute>],
    ["/cursos/a/b/~abc", "/app/cursos/a/b/~abc", <PortalLesson />],
  ])("com o portal desligado, %s vai direto para %s, sem a moldura do visitante nem pedir o portal", async (url, target, page) => {
      portal = false;
      let release = () => {};
      contextGate = new Promise<void>((resolve) => { release = resolve; });
      const calls = portalFetch();
      mount(url, page);
      // Enquanto o contexto não chega, só o carregando, como na tela de hoje.
      expect(await screen.findByRole("status", { name: "Carregando conteúdo" })).toBeInTheDocument();
      expect(screen.queryByRole("banner")).toBeNull();
      expect(screen.queryByRole("link", { name: "Entrar" })).toBeNull();
      release();
      expect(await screen.findByTestId("location")).toHaveTextContent(target);
      expect(calls.filter((call) => call.name.startsWith("app_portal_"))).toEqual([]);
    });

  it("contexto sem portal_enabled (banco ainda sem a migration) vale como portal desligado", async () => {
    portal = undefined;
    const calls = portalFetch();
    mount("/");
    expect(await screen.findByTestId("location")).toHaveTextContent("/app/cursos");
    expect(calls.filter((call) => call.name.startsWith("app_portal_"))).toEqual([]);
  });

  it("falha ao ler o contexto mostra o erro com nova tentativa, sem a moldura do visitante", async () => {
    let fail = true;
    portalFetch();
    const base = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => fail && String(input).endsWith("/app_public_context")
      ? json({ code: "PGRST002", message: "Could not query the database" }, 503) : base(input, init));
    mount();
    expect(await screen.findByRole("button", { name: "Tentar novamente" })).toBeInTheDocument();
    expect(screen.queryByRole("banner")).toBeNull();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Cursos de gestão" })).toBeInTheDocument();
  });

  it("portal desligado depois de a página abrir (recusa da RPC) também leva à área de membros", async () => {
    portalFetch(() => json({ code: "P0001", message: "Portal indisponível." }, 400));
    mount("/?q=estr");
    expect(await screen.findByTestId("location")).toHaveTextContent("/app/cursos?q=estr");
  });

  it("curso ou aula indisponível mostra Página não encontrada com o caminho do catálogo", async () => {
    portalFetch(() => json({ code: "P0001", message: "Aula indisponível." }, 400));
    mount("/cursos/a/b/~id", <PortalRoute name="app_portal_lesson" args={{ p_id: "id" }}>{() => <h1>Aula</h1>}</PortalRoute>);
    expect(await screen.findByRole("heading", { level: 1, name: "Página não encontrada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver todos os cursos" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/entrar?returnTo=%2Fapp%2Fcursos%2Fa%2Fb%2F~id");
  });

  it("falha de conexão mostra o erro com nova tentativa, sem dizer que a página não existe", async () => {
    let fail = true;
    portalFetch(() => fail ? json({ code: "PGRST002", message: "Could not query the database" }, 503) : json(catalog([card("estrategia")])));
    mount();
    expect(await screen.findByRole("button", { name: "Tentar novamente" })).toBeInTheDocument();
    expect(screen.queryByText("Página não encontrada")).not.toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Cursos de gestão" })).toBeInTheDocument();
  });

  it.each([["/", "/app/cursos"], ["/cursos/a/b/~id?t=1", "/app/cursos/a/b/~id?t=1"]])("membro logado em %s vai para %s", async (url, target) => {
    portalFetch();
    const token = [btoa('{"alg":"HS256"}'), btoa(JSON.stringify({ sub: "membro-1", exp: Math.floor(Date.now() / 1000) + 3600 })), btoa("assinatura")]
      .map((part) => part.replace(/=/g, "")).join(".");
    await client().auth.setSession({ access_token: token, refresh_token: "sintetico" });
    mount(url, url === "/" ? <PortalHome /> : <PortalRoute name="app_portal_lesson" args={{ p_id: "id" }}>{() => <h1>Aula</h1>}</PortalRoute>);
    expect(await screen.findByTestId("location")).toHaveTextContent(target);
    await act(async () => { await client().auth.signOut({ scope: "local" }); });
  });
});
