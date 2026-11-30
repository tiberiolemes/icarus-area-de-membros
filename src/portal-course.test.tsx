import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
import { cache, client, internalPath } from "./api";
import type { PortalCourseDetail, PortalLessonDetail, UnlockPlan } from "./api";
import { AuthProvider } from "./auth";
import { dropPortalStatic } from "./portal-data";
import { PortalCourse, PortalLesson } from "./pages/portal";

const previa = "11111111-1111-4111-8111-111111111111", fechada = "22222222-2222-4222-8222-222222222222", outra = "33333333-3333-4333-8333-333333333333";
const plan = (slug: string, name: string): UnlockPlan => ({ id: `id-${slug}`, slug, name, price_cents: 49_700, access_months: 12, interest_free: true });
function courseData(fields: Partial<PortalCourseDetail["course"]> = {}): PortalCourseDetail {
  return {
    course: { slug: "estrategia", title: "Estratégia de cursos digitais", summary: "Resumo", cover_id: null, cover_focus: "50% 50%", module_count: 1,
      lesson_count: 2, duration_seconds: 900, rating: { average: 4.8, count: 23 }, description: "<p>Planeje o curso inteiro.</p>",
      access_mode: "plans", unlock_plans: [plan("anual", "Plano anual")], ...fields },
    modules: [{ slug: "modulo-1", title: "Primeiros passos", sections: [{ title: "Aulas do módulo", is_bonus: false, is_default: true, lessons: [
      { id: previa, title: "Boas-vindas", duration_seconds: 300, type: "video", preview: true },
      { id: fechada, title: "Precificação", duration_seconds: 600, type: "video", preview: false },
    ] }] }],
    testimonials: [{ stars: 5, comment: "Curso direto ao ponto.", name: "Ana S." }, { stars: 4, comment: "Bons exemplos.", name: "Bruno" }],
  };
}
function lessonData(id: string, fields: Partial<PortalLessonDetail["lesson"]> = {}): PortalLessonDetail {
  return {
    lesson: { id, title: `Aula ${id.slice(0, 1)}`, body: "<p>Descrição da aula.</p>", type: "video", duration_seconds: 300, has_media: true, ...fields },
    course: { slug: "estrategia", title: "Estratégia de cursos digitais" }, module: { slug: "modulo-1", title: "Primeiros passos" },
  };
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const youtube = { url: "https://www.youtube-nocookie.com/embed/abcdefghijk?rel=0&enablejsapi=1", expires_at: "2099-01-01T00:00:00Z", provider: "youtube" };

let registration = false;
type Reply = (args: Record<string, unknown>) => Response | Promise<Response>;
function stub({ course = () => json(courseData()), lesson = (args) => json(lessonData(String(args.p_id))), media = () => json(youtube) }:
  { course?: Reply; lesson?: Reply; media?: Reply } = {}) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), args = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.endsWith("/auth/v1/user")) return json({ id: "membro-1", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() });
    const name = url.includes("/rpc/") ? url.split("/rpc/")[1] : url.split("/functions/v1/")[1];
    calls.push({ name, args });
    if (name === "app_public_context") return json({ name: "Escola", registration_enabled: registration, portal_enabled: true });
    if (name === "app_portal_course") return course(args);
    if (name === "app_portal_lesson") return lesson(args);
    if (name === "media") return media(args);
    return json({});
  }));
  return calls;
}
function Location() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
}
function mount(url: string, extra?: React.ReactNode) {
  return render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={[url]}><AuthProvider>{extra}<Routes>
    <Route path="/cursos/:curso" element={<PortalCourse />} />
    <Route path="/cursos/:curso/:modulo/:aula" element={<PortalLesson />} />
    <Route path="/app/*" element={<Location />} />
  </Routes></AuthProvider></MemoryRouter></QueryClientProvider>);
}
const lessonUrl = (id: string) => `/cursos/estrategia/modulo-1/~${id}`;

beforeEach(() => { cache.clear(); localStorage.clear(); sessionStorage.clear(); registration = false; vi.stubGlobal("scrollTo", vi.fn()); });
afterEach(() => { cleanup(); cache.clear(); dropPortalStatic(); vi.unstubAllGlobals(); });

describe("página pública do curso", () => {
  it("mostra o curso, a nota, a prévia, a aula fechada com volta, a compra e os depoimentos", async () => {
    stub();
    mount("/cursos/estrategia");
    expect(await screen.findByRole("heading", { level: 1, name: "Estratégia de cursos digitais" })).toBeInTheDocument();
    expect(screen.getByText("Nota 4,8 de 5, 23 avaliações")).toHaveClass("sr-only");
    expect(screen.getByText("Planeje o curso inteiro.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Assistir à prévia" })).toHaveAttribute("href", lessonUrl(previa));

    const syllabus = screen.getByRole("region", { name: "Conteúdo do curso" });
    expect(within(syllabus).getByRole("link", { name: /Boas-vindas/ })).toHaveAttribute("href", lessonUrl(previa));
    const closed = within(syllabus).getByRole("link", { name: /Precificação/ });
    expect(closed).toHaveAccessibleName(/Aula fechada/);
    const href = `/entrar?returnTo=%2Fapp%2Fcursos%2Festrategia%2Fmodulo-1%2F~${fechada}`;
    expect(closed).toHaveAttribute("href", href);
    expect(internalPath(new URLSearchParams(href.split("?")[1]).get("returnTo"))).toBe(`/app/cursos/estrategia/modulo-1/~${fechada}`);

    const plans = screen.getByRole("region", { name: "Planos que liberam este curso" });
    expect(within(plans).getByRole("heading", { level: 3, name: "Plano anual" })).toBeInTheDocument();
    expect(within(plans).getByRole("link", { name: "Comprar este curso" })).toHaveAttribute("href", "/checkout?plano=anual");

    const testimonials = screen.getByRole("region", { name: "O que dizem os alunos" });
    const items = within(testimonials).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByRole("img", { name: "Nota 5 de 5" })).toBeInTheDocument();
    expect(within(items[0]).getByText("Curso direto ao ponto.")).toBeInTheDocument();
    expect(within(items[0]).getByText("Ana S.")).toBeInTheDocument();
  });

  it("com dois planos, cada cartão tem Comprar", async () => {
    stub({ course: () => json(courseData({ unlock_plans: [plan("anual", "Plano anual"), plan("mensal", "Plano mensal")] })) });
    mount("/cursos/estrategia");
    const plans = await screen.findByRole("region", { name: "Planos que liberam este curso" });
    const buy = within(plans).getAllByText("Comprar", { selector: "a" });
    expect(buy.map((link) => link.getAttribute("href"))).toEqual(["/checkout?plano=anual", "/checkout?plano=mensal"]);
    expect(within(plans).queryByText("Comprar este curso")).toBeNull();
  });

  it("curso da assinatura mostra Ver planos e curso de membros leva a criar conta com volta ao curso", async () => {
    stub({ course: () => json(courseData({ access_mode: "subscribers", unlock_plans: [] })) });
    mount("/cursos/estrategia");
    expect(await screen.findByRole("link", { name: "Ver planos" })).toHaveAttribute("href", "/checkout");
    cleanup();
    cache.clear();
    registration = true;
    stub({ course: () => json(courseData({ access_mode: "members", unlock_plans: [] })) });
    mount("/cursos/estrategia");
    expect(await screen.findByText("Este curso é liberado para quem tem conta.")).toBeInTheDocument();
    const signup = screen.getAllByRole("link", { name: "Criar conta" });
    expect(signup.map((link) => link.getAttribute("href"))).toEqual(["/cadastro?returnTo=%2Fapp%2Fcursos%2Festrategia", "/cadastro?returnTo=%2Fapp%2Fcursos%2Festrategia"]);
  });

  it.each([["/cursos/estrategia", "/app/cursos/estrategia"], [lessonUrl(previa), `/app/cursos/estrategia/modulo-1/~${previa}`]])(
    "membro logado em %s vai para %s", async (url, target) => {
      stub();
      const token = [btoa('{"alg":"HS256"}'), btoa(JSON.stringify({ sub: "membro-1", exp: Math.floor(Date.now() / 1000) + 3600 })), btoa("assinatura")]
        .map((part) => part.replace(/=/g, "")).join(".");
      await client().auth.setSession({ access_token: token, refresh_token: "sintetico" });
      mount(url);
      expect(await screen.findByTestId("location")).toHaveTextContent(target);
      await act(async () => { await client().auth.signOut({ scope: "local" }); });
    });
});

describe("aula de prévia do visitante", () => {
  it("vídeo pede a mídia de prévia e mostra o YouTube, sem comentários, notas nem materiais, e chama para continuar", async () => {
    registration = true;
    const calls = stub();
    const { container } = mount(lessonUrl(previa));
    expect(await screen.findByRole("heading", { level: 1, name: "Aula 1" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Estratégia de cursos digitais" })).toHaveAttribute("href", "/cursos/estrategia");
    const frame = await screen.findByTitle("Aula 1");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame).toHaveAttribute("src", youtube.url);
    expect(frame).toHaveAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen");
    expect(frame).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    expect(calls.filter((call) => call.name === "media").map((call) => call.args)).toEqual([{ kind: "preview", id: previa }]);
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText(/Comentários|Anotações|Materiais|Marcar como concluída|Avaliar/)).toBeNull();
    expect(container.querySelector("textarea")).toBeNull();

    const aside = screen.getByRole("complementary", { name: "Continue o curso" });
    expect(within(aside).getByText("Crie sua conta ou entre para assistir às aulas fechadas.")).toBeInTheDocument();
    expect(within(aside).getByRole("link", { name: "Criar conta" })).toHaveAttribute("href", `/cadastro?returnTo=%2Fapp%2Fcursos%2Festrategia%2Fmodulo-1%2F~${previa}`);
    expect(within(aside).getByRole("link", { name: "Ver o curso" })).toHaveAttribute("href", "/cursos/estrategia");
  });

  it("sem cadastro aberto, a chamada é Entrar", async () => {
    stub();
    mount(lessonUrl(previa));
    const aside = await screen.findByRole("complementary", { name: "Continue o curso" });
    await waitFor(() => expect(within(aside).getByText("Entre para assistir às aulas fechadas.")).toBeInTheDocument());
    expect(within(aside).getByRole("link", { name: "Entrar" })).toHaveAttribute("href", `/entrar?returnTo=%2Fapp%2Fcursos%2Festrategia%2Fmodulo-1%2F~${previa}`);
  });

  it("aula de texto mostra o corpo sem script e não pede mídia", async () => {
    const calls = stub({ lesson: (args) => json(lessonData(String(args.p_id), { type: "text", has_media: false,
      body: '<p>Texto da aula.</p><script>window.invadido = true</script><img src="x" onerror="window.invadido = true">' })) });
    const { container } = mount(lessonUrl(previa));
    expect(await screen.findByText("Texto da aula.")).toBeInTheDocument();
    expect(container.querySelector("script, img[onerror], iframe, video")).toBeNull();
    expect(calls.map((call) => call.name)).not.toContain("media");
  });

  it.each([["supabase", "video", "VIDEO"], ["storage", "video", "VIDEO"], ["local-demo", "audio", "AUDIO"], ["youtube", "audio", "AUDIO"]])(
    "provedor %s em aula de %s toca como arquivo", async (provider, type, tag) => {
      stub({ lesson: (args) => json(lessonData(String(args.p_id), { type })),
        media: () => json({ url: "https://arquivos.example.test/aula.mp4?token=1", expires_at: "2099-01-01T00:00:00Z", provider }) });
      const { container } = mount(lessonUrl(previa));
      await screen.findByRole("heading", { level: 1, name: "Aula 1" });
      await waitFor(() => expect(container.querySelector("video, audio")).not.toBeNull());
      const media = container.querySelector<HTMLMediaElement>("video, audio")!;
      expect(media.tagName).toBe(tag);
      expect(media).toHaveAttribute("src", "https://arquivos.example.test/aula.mp4?token=1");
      expect(media).toHaveAttribute("controls");
      if (tag === "VIDEO") expect(media).toHaveAttribute("playsinline");
      expect(container.querySelector("iframe")).toBeNull();
    });

  it.each([[404, "FILE_UNAVAILABLE"], [400, "P0001"]])("recusa da mídia (%i %s) mostra a mensagem e Tentar de novo", async (status, code) => {
    let refuse = true;
    const calls = stub({ media: () => refuse ? json({ code, message: "Arquivo não configurado ou upload pendente." }, status) : json(youtube) });
    mount(lessonUrl(previa));
    expect(await screen.findByRole("alert")).toHaveTextContent("Arquivo não configurado ou upload pendente.");
    refuse = false;
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByTitle("Aula 1")).toHaveAttribute("src", youtube.url);
    expect(calls.filter((call) => call.name === "media")).toHaveLength(2);
  });

  it.each([[404, "FILE_UNAVAILABLE"], [400, "P0001"]])("portal desligado na mídia (%i %s) leva à área de membros", async (status, code) => {
    stub({ media: () => json({ code, message: "Portal indisponível." }, status) });
    mount(lessonUrl(previa));
    expect(await screen.findByTestId("location")).toHaveTextContent(`/app/cursos/estrategia/modulo-1/~${previa}`);
  });

  it.each(["boas-vindas", "~abc", "~ABCDEF12-1111-4111-8111-111111111111", `~${previa}x`])("endereço de aula %s, fora do formato da Edge, é página não encontrada sem consultar a aula", async (aula) => {
    const calls = stub();
    mount(`/cursos/estrategia/modulo-1/${aula}`);
    expect(await screen.findByRole("heading", { level: 1, name: "Página não encontrada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver todos os cursos" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button", { name: /Tentar/ })).toBeNull();
    expect(calls.map((call) => call.name)).not.toContain("app_portal_lesson");
  });

  it("o ~ codificado (%7E) abre a aula, como na Edge", async () => {
    stub();
    mount(`/cursos/estrategia/modulo-1/%7E${previa}`);
    expect(await screen.findByRole("heading", { level: 1, name: "Aula 1" })).toBeInTheDocument();
  });

  it("ao trocar de aula na mesma rota, a aula anterior não fica na tela enquanto a nova carrega", async () => {
    let release = () => {};
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    stub({ lesson: async (args) => {
      if (args.p_id === outra) await waiting;
      return json(lessonData(String(args.p_id)));
    } });
    mount(lessonUrl(previa), <Link to={lessonUrl(outra)}>Outra aula</Link>);
    expect(await screen.findByRole("heading", { level: 1, name: "Aula 1" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Outra aula" }));
    await waitFor(() => expect(screen.queryByRole("heading", { level: 1, name: "Aula 1" })).toBeNull());
    release();
    expect(await screen.findByRole("heading", { level: 1, name: "Aula 3" })).toBeInTheDocument();
  });
});
