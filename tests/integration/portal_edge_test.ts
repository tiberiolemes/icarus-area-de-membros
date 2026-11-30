import { assert, assertEquals, assertNotEquals, assertStringIncludes } from "jsr:@std/assert@1.0.19";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import type { Dependencies } from "../../supabase/functions/_shared/client.ts";
import { imageSize } from "../../supabase/functions/_shared/files.ts";
import { escapeHtml, githubImage, jsonScript, plainParagraphs, pushedText, robotsTxt, sitemapXml, starsText } from "../../supabase/functions/portal/html.ts";
import { createHandler, publicPath } from "../../supabase/functions/portal/index.ts";

const shell = await Deno.readTextFile("index.html");
const fonts: Record<string, Uint8Array> = {
  "/brand/Inter-Regular.ttf": await Deno.readFile("public/brand/Inter-Regular.ttf"),
  "/brand/Inter-SemiBold.ttf": await Deno.readFile("public/brand/Inter-SemiBold.ttf"),
};
const preview = "33333333-3333-4333-8333-333333333333", closed = "44444444-4444-4444-8444-444444444444", cover = "55555555-5555-4555-8555-555555555555";
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
const refuse = (message: string) => json({ code: "P0001", message, details: null, hint: null }, 400);
// A, do GitHub e em destaque; B, fora dele. Os mesmos itens de src/shelf-page.test.tsx.
const organizer = { id: "item-a", name: "Organizador", url: "https://github.com/dono/organizador", kind: "tool", category_id: "cat-automacao", description: "Organiza as tarefas do dia.", uses: ["Listar", "Lembrar"], alternative_to: "Planilhas", getting_started: "npm i -g organizador\norganizador hoje", level: "easy", requirements: ["Node 20"], cost: "free", tested: true, featured: true, github: { repo: "dono/organizador", stars: 1240, pushed_at: "2026-11-20T12:00:00Z" }, preview_path: null };
const editor = { id: "item-b", name: "Editor", url: "https://exemplo.com.br/editor", kind: "app", category_id: "cat-escrita", description: "Escreve rascunhos.", uses: [] as string[], alternative_to: "", getting_started: "", level: "medium", requirements: [] as string[], cost: "freemium", tested: false, featured: false, github: null, preview_path: null as string | null };
const card = { slug: "estrategia", title: "Estratégia", summary: "Do posicionamento à primeira turma.", cover_id: cover, cover_focus: "30% 40%", module_count: 2, lesson_count: 12, duration_seconds: 12000, rating: { average: 4.8, count: 23 } };
function fixtures() {
  return {
    app_public_context: { name: "Escola", logo_light: null, logo_dark: null, brand_color: "#1d4ed8", portal_enabled: true, registration_enabled: true } as Record<string, unknown>,
    app_portal_catalog: { title: "Cursos", subtitle: "Aprenda no seu ritmo.", items: [card], total: 1, page: 1, page_size: 20 } as Record<string, unknown>,
    app_portal_course: {
      course: { ...card, description: "<p>Do posicionamento</p><p>à primeira turma &amp; mais.</p>", access_mode: "plans", unlock_plans: [{ id: closed, slug: "anual", name: "Anual", price_cents: 9700, access_months: 12, interest_free: false }] },
      modules: [{ slug: "modulo-1", title: "Módulo 1", sections: [{ title: "Padrão", is_bonus: false, is_default: true, lessons: [
        { id: preview, title: "Boas-vindas", duration_seconds: 300, type: "video", preview: true },
        { id: closed, title: "Estratégia avançada", duration_seconds: 600, type: "video", preview: false },
      ] }] }],
      testimonials: [{ stars: 5, comment: "Mudou meu jeito de vender.", name: "Ana S." }],
    } as Record<string, unknown> & { course: Record<string, unknown> },
    app_portal_lesson: { lesson: { id: preview, title: "Boas-vindas", body: "<p>Comece por aqui.</p>", type: "video", duration_seconds: 300, has_media: true }, course: { slug: "estrategia", title: "Estratégia" }, module: { slug: "modulo-1", title: "Módulo 1" } } as Record<string, unknown>,
    app_portal_sitemap: { courses: [{ slug: "estrategia", previews: [{ module_slug: "modulo-1", id: preview }] }] } as Record<string, unknown>,
    app_portal_cover: `course-cover/${cover}/${cover}.webp` as string | null,
    app_portal_shelf: { name: "Ferramentas", intro: "Indicações da equipe", github_due: false, categories: [{ id: "cat-escrita", name: "Escrita" }, { id: "cat-automacao", name: "Automação" }], items: [organizer, editor] } as Record<string, unknown> & { items: Record<string, unknown>[] },
  };
}
/** Contexto com a Prateleira ligada e o nome "Ferramentas", como app_public_context devolve desde a 2.18.0. */
function withShelf(data = fixtures()) {
  data.app_public_context = { ...data.app_public_context, modules: { shelf: true }, shelf_name: "Ferramentas" };
  return data;
}
type Data = ReturnType<typeof fixtures>;
type Route = (url: URL, init: RequestInit) => Response | Promise<Response> | undefined;
function deps({ data = fixtures(), refusal = {}, route = () => undefined, env = {} }: { data?: Data; refusal?: Record<string, string>; route?: Route; env?: Record<string, string> } = {}) {
  const requests: { url: URL; method: string; headers: Headers; body: unknown; init: RequestInit }[] = [];
  const values: Record<string, string> = { SUPABASE_URL: "http://127.0.0.1:58521", SUPABASE_ANON_KEY: "local-public", SUPABASE_SERVICE_ROLE_KEY: "local-test-secret", APP_ORIGIN: "http://127.0.0.1:8088", ICARUS_MODE: "local", ...env };
  const fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push({ url, method: init.method ?? "GET", headers: new Headers(init.headers), body: typeof init.body === "string" ? JSON.parse(init.body) : init.body, init });
    const routed = await route(url, init); if (routed) return routed;
    if (url.href === "http://127.0.0.1:8088/index.html") return new Response(shell, { headers: { "content-type": "text/html" } });
    if (fonts[url.pathname]) return new Response(fonts[url.pathname].slice());
    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
    if (rpc && refusal[rpc]) return refuse(refusal[rpc]);
    if (rpc && rpc in data) return json(data[rpc as keyof Data]);
    throw Error(`Pedido inesperado: ${init.method ?? "GET"} ${url.href}`);
  }) as typeof globalThis.fetch;
  const d: Dependencies = { env: (name) => values[name], fetch, client: createClient };
  return { d, requests, handler: createHandler(d) };
}
const get = (handler: (req: Request) => Promise<Response>, path: string, method = "GET") => handler(new Request(`http://127.0.0.1:58521/functions/v1/portal${path}`, { method }));
const rpcs = (requests: { url: URL }[]) => requests.map((r) => r.url.pathname).filter((p) => p.startsWith("/rest/v1/rpc/")).map((p) => p.slice(13));
const between = (html: string, start: string, end: string) => html.slice(html.indexOf(start) + start.length, html.indexOf(end, html.indexOf(start)));
const ogImage = (html: string) => html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? "";

Deno.test("portal: caminho público sem o prefixo das funções", () => {
  for (const [from, to] of [["/functions/v1/portal", "/"], ["/functions/v1/portal/", "/"], ["/portal", "/"], ["/portal/cursos/a", "/cursos/a"], ["/", "/"], ["/portal-arquivos/capa/a/b", "/portal-arquivos/capa/a/b"], ["/portal/portal-arquivos/x", "/portal-arquivos/x"]])
    assertEquals(publicPath(new URL(from, "http://x")), to, from);
});

Deno.test("portal: escape, ilha de dados e parágrafos em texto puro", () => {
  assertEquals(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  assertEquals(jsonScript({ a: "</script><!--" }), '{"a":"\\u003c/script>\\u003c!--"}');
  assertEquals(plainParagraphs("<p>Um &amp;lt; dois&nbsp;e <b>três</b></p><p></p><ul><li>a &quot;b&quot;</li><li>&#39;c&#39; &gt; d</li></ul><script>x()</script>"), ["Um &lt; dois e três", 'a "b"', "'c' > d"]);
});

Deno.test("portal: catálogo com meta, canônico, imagem, dados estruturados, conteúdo e ilha", async () => {
  const { handler, requests } = deps();
  const res = await get(handler, "/");
  assertEquals(res.status, 200);
  assertEquals([res.headers.get("content-type"), res.headers.get("cache-control")], ["text/html; charset=utf-8", "no-cache"]);
  const html = await res.text();
  assertStringIncludes(html, "<title>Cursos · Escola</title>");
  assertStringIncludes(html, '<meta name="robots" content="index,follow"/>');
  assert(!html.includes("noindex"), "sem noindex");
  assertStringIncludes(html, '<meta name="description" content="Aprenda no seu ritmo."/>');
  assertStringIncludes(html, '<link rel="canonical" href="http://127.0.0.1:8088/"/>');
  assert(/^http:\/\/127\.0\.0\.1:8088\/portal-arquivos\/imagem\/catalogo\/[0-9a-f]{16}\.png$/.test(ogImage(html)), ogImage(html));
  for (const tag of ['<meta property="og:type" content="website"/>', '<meta property="og:site_name" content="Escola"/>', '<meta property="og:locale" content="pt_BR"/>', '<meta property="og:url" content="http://127.0.0.1:8088/"/>', '<meta property="og:image:width" content="1200"/>', '<meta property="og:image:height" content="630"/>', '<meta name="twitter:card" content="summary_large_image"/>', `<meta name="twitter:image" content="${ogImage(html)}"/>`])
    assertStringIncludes(html, tag);
  assertEquals(html.indexOf("</head>") > html.indexOf("application/ld+json"), true);
  const ld = JSON.parse(between(html, '<script type="application/ld+json">', "</script>"));
  assertEquals(ld, { "@context": "https://schema.org", "@type": "ItemList", itemListElement: [{ "@type": "ListItem", position: 1, url: "http://127.0.0.1:8088/cursos/estrategia" }] });
  assertStringIncludes(html, '<div id="portal-static" class="public-layout portal">');
  assertStringIncludes(html, '</div><div id="root"></div><script type="application/json" id="portal-data">');
  assertStringIncludes(html, 'href="/cursos/estrategia"');
  assertStringIncludes(html, '<header class="public-top portal-top"><a class="portal-brand" href="/">');
  assertStringIncludes(html, 'href="/entrar?returnTo=%2Fapp%2Fcursos">Entrar</a>');
  assertStringIncludes(html, 'href="/cadastro?returnTo=%2Fapp%2Fcursos">Criar conta</a>');
  assertStringIncludes(html, '<main id="main" class="public-main portal-main">');
  assertStringIncludes(html, '<section class="portal-hero"><h1>Cursos</h1><p>Aprenda no seu ritmo.</p></section>');
  assertStringIncludes(html, '<form class="portal-tools" role="search" action="/" method="get">');
  assertStringIncludes(html, `<img class="portal-cover" src="/portal-arquivos/capa/estrategia/${cover}" alt="" style="object-position:30% 40%"/>`);
  assertStringIncludes(html, '<p class="portal-meta">2 módulos · 12 aulas · 3 h 20 min</p>');
  assertStringIncludes(html, '<span class="sr-only">Nota 4,8 de 5, 23 avaliações</span>');
  assertStringIncludes(html, '<p class="portal-summary">Do posicionamento à primeira turma.</p>');
  assert(!html.includes("portal-pager"));
  const island = JSON.parse(between(html, '<script type="application/json" id="portal-data">', "</script>"));
  assertEquals(island.queries.map((q: unknown[]) => q[0]), [["app_public_context", {}], ["app_portal_catalog", { p_query: "", p_page: 1, p_sort: "recent" }]]);
  assertStringIncludes(html, '["app_portal_catalog",{"p_query":"","p_page":1,"p_sort":"recent"}]');
  assertEquals(island.queries[1][1].total, 1);
  // Sem busca, uma chamada só do catálogo serve à página e ao cartão da imagem.
  assertEquals(rpcs(requests).sort(), ["app_portal_catalog", "app_public_context"]);
  assert(requests.every((r) => !r.url.pathname.startsWith("/rest/") || r.headers.get("apikey") === "local-public"), "RPC do visitante com a chave pública");
});

Deno.test("portal: catálogo com busca, ordem ou página fica fora do índice e mantém o canônico", async () => {
  const { handler, requests } = deps();
  const html = await (await get(handler, "/?q=x")).text();
  assertStringIncludes(html, '<meta name="robots" content="noindex,follow"/>');
  assertStringIncludes(html, '<link rel="canonical" href="http://127.0.0.1:8088/"/>');
  assertStringIncludes(html, '["app_portal_catalog",{"p_query":"x","p_page":1,"p_sort":"recent"}]');
  // O cartão usa o total sem busca: a segunda chamada vai sem argumentos.
  assertEquals(requests.filter((r) => r.url.pathname.endsWith("/app_portal_catalog")).map((r) => r.body), [{ p_query: "x", p_page: 1, p_sort: "recent" }, {}]);
  const plain = await (await get(deps().handler, "/")).text();
  assertEquals(ogImage(html), ogImage(plain));
  for (const path of ["/?ordem=title", "/?page=2", "/?ordem=duration&page=3"]) assertStringIncludes(await (await get(deps().handler, path)).text(), 'content="noindex,follow"', path);
  // Os mesmos padrões do React: ordem desconhecida, página fora do intervalo e busca longa.
  const odd = deps();
  await get(odd.handler, `/?ordem=progress&page=999999&q=${"a".repeat(250)}`);
  assertEquals(odd.requests.find((r) => r.url.pathname.endsWith("/app_portal_catalog"))?.body, { p_query: "a".repeat(200), p_page: 100000, p_sort: "recent" });
  assertStringIncludes(await (await get(deps().handler, "/?page=abc")).text(), 'content="index,follow"');
});

Deno.test("portal: paginação e catálogo vazio", async () => {
  const data = fixtures();
  data.app_portal_catalog = { ...data.app_portal_catalog, total: 45, page: 2 };
  const html = await (await get(deps({ data }).handler, "/?page=2&ordem=title")).text();
  assertStringIncludes(html, '<nav class="portal-pager" aria-label="Paginação">');
  assertStringIncludes(html, 'href="/?ordem=title&amp;page=1" rel="prev">Página anterior</a>');
  assertStringIncludes(html, 'href="/?ordem=title&amp;page=3" rel="next">Próxima página</a>');
  assertStringIncludes(html, '"position":21');
  data.app_portal_catalog = { ...data.app_portal_catalog, items: [], total: 0, page: 1 };
  assertStringIncludes(await (await get(deps({ data }).handler, "/")).text(), "Nenhum curso publicado no portal.");
  assertStringIncludes(await (await get(deps({ data }).handler, "/?q=zzz")).text(), "Nenhum curso corresponde à busca.");
});

Deno.test("portal: página do curso com Course, oferta, nota, prévia pública e aula fechada levando a entrar", async () => {
  const { handler, requests } = deps();
  const res = await get(handler, "/cursos/estrategia/");
  assertEquals(res.status, 200);
  const html = await res.text();
  assertStringIncludes(html, "<title>Estratégia · Escola</title>");
  assertStringIncludes(html, '<link rel="canonical" href="http://127.0.0.1:8088/cursos/estrategia"/>');
  assertStringIncludes(html, '<meta name="twitter:card" content="summary_large_image"/>');
  assertStringIncludes(html, '<meta name="description" content="Do posicionamento à primeira turma."/>');
  assert(/\/portal-arquivos\/imagem\/curso\/estrategia\/[0-9a-f]{16}\.png$/.test(ogImage(html)), ogImage(html));
  const ld = JSON.parse(between(html, '<script type="application/ld+json">', "</script>"));
  assertEquals(ld, {
    "@context": "https://schema.org", "@type": "Course", name: "Estratégia", description: "Do posicionamento à primeira turma.", url: "http://127.0.0.1:8088/cursos/estrategia", image: ogImage(html), inLanguage: "pt-BR",
    provider: { "@type": "Organization", name: "Escola", url: "http://127.0.0.1:8088/" },
    hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online", courseWorkload: "PT3H20M" },
    aggregateRating: { "@type": "AggregateRating", ratingValue: 4.8, ratingCount: 23, bestRating: 5, worstRating: 1 },
    offers: [{ "@type": "Offer", category: "Paid", price: "97.00", priceCurrency: "BRL", url: "http://127.0.0.1:8088/checkout?plano=anual" }],
  });
  assertStringIncludes(html, '<article class="portal-course"><header class="portal-hero">');
  assertStringIncludes(html, "<h1>Estratégia</h1>");
  assertStringIncludes(html, '<div class="portal-description"><p>Do posicionamento</p><p>à primeira turma &amp; mais.</p></div>');
  assertStringIncludes(html, `<p class="portal-cta"><a class="button primary" href="/cursos/estrategia/modulo-1/~${preview}">Assistir à prévia</a></p>`);
  assertStringIncludes(html, "Planos que liberam este curso");
  assertStringIncludes(html, "12 meses de acesso");
  assertStringIncludes(html, 'href="/checkout?plano=anual">Comprar este curso</a>');
  assertStringIncludes(html, "Conteúdo do curso");
  assertStringIncludes(html, "<h3>Módulo 1</h3>");
  assert(!html.includes("<h4>Padrão</h4>"), "seção padrão sem título");
  assertStringIncludes(html, `href="/cursos/estrategia/modulo-1/~${preview}"><span>Boas-vindas</span><small>5 min</small><span class="portal-lesson-state">Prévia</span></a>`);
  assertStringIncludes(html, `href="/entrar?returnTo=%2Fapp%2Fcursos%2Festrategia%2Fmodulo-1%2F~${closed}"><span>Estratégia avançada</span><small>10 min</small><span class="portal-lesson-state">Fechada</span></a>`);
  assertStringIncludes(html, "O que dizem os alunos");
  assertStringIncludes(html, "<figure><blockquote>Mudou meu jeito de vender.</blockquote><figcaption>Ana S.</figcaption></figure>");
  assertStringIncludes(html, 'href="/entrar?returnTo=%2Fapp%2Fcursos%2Festrategia">Entrar</a>');
  assertStringIncludes(html, '["app_portal_course",{"p_slug":"estrategia"}]');
  assertEquals(rpcs(requests).sort(), ["app_portal_course", "app_public_context"]);
  const renamed = fixtures();
  renamed.app_portal_course.course = { ...renamed.app_portal_course.course, title: "Estratégia 2" };
  assertNotEquals(ogImage(await (await get(deps({ data: renamed }).handler, "/cursos/estrategia")).text()), ogImage(html));
});

Deno.test("portal: regras de acesso sem plano, sem nota, sem duração e sem cadastro aberto", async () => {
  const data = fixtures();
  data.app_public_context = { ...data.app_public_context, registration_enabled: false };
  data.app_portal_course.course = { ...data.app_portal_course.course, access_mode: "subscribers", unlock_plans: [], rating: null, duration_seconds: 0, summary: "" };
  data.app_portal_course.testimonials = [];
  let html = await (await get(deps({ data }).handler, "/cursos/estrategia")).text();
  const ld = JSON.parse(between(html, '<script type="application/ld+json">', "</script>"));
  assertEquals([ld.offers, ld.aggregateRating, ld.hasCourseInstance], [undefined, undefined, undefined]);
  assertStringIncludes(html, '<meta name="description" content="Curso de Escola."/>');
  assertStringIncludes(html, "Este curso faz parte da assinatura da plataforma.");
  assertStringIncludes(html, 'href="/checkout">Ver planos</a>');
  assert(!html.includes("Criar conta") && !html.includes("O que dizem os alunos") && !html.includes("portal-rating"));
  data.app_portal_course.course = { ...data.app_portal_course.course, access_mode: "members" };
  html = await (await get(deps({ data }).handler, "/cursos/estrategia")).text();
  assertStringIncludes(html, "Este curso é liberado para quem tem conta.");
  assert(!html.includes("Criar conta"));
  data.app_public_context = { ...data.app_public_context, registration_enabled: true };
  assertStringIncludes(await (await get(deps({ data }).handler, "/cursos/estrategia")).text(), 'href="/cadastro?returnTo=%2Fapp%2Fcursos%2Festrategia">Criar conta</a>');
  data.app_portal_course.course = { ...data.app_portal_course.course, access_mode: "plans", unlock_plans: [{ slug: "mensal", name: "Mensal", price_cents: 1990, access_months: 1 }, { slug: "anual", name: "Anual", price_cents: 9700, access_months: 12 }] };
  html = await (await get(deps({ data }).handler, "/cursos/estrategia")).text();
  assertStringIncludes(html, "1 mês de acesso");
  assertStringIncludes(html, 'href="/checkout?plano=mensal">Comprar</a>');
  assertStringIncludes(html, 'href="/checkout?plano=anual">Comprar</a>');
  assertEquals(JSON.parse(between(html, '<script type="application/ld+json">', "</script>")).offers.map((o: { price: string }) => o.price), ["19.90", "97.00"]);
});

Deno.test("portal: aula de prévia com trilha, player, chamada e BreadcrumbList", async () => {
  const { handler, requests } = deps();
  const res = await get(handler, `/cursos/estrategia/modulo-1/~${preview}`);
  assertEquals(res.status, 200);
  const html = await res.text();
  assertStringIncludes(html, "<title>Boas-vindas · Estratégia · Escola</title>");
  assertStringIncludes(html, '<meta name="description" content="Comece por aqui."/>');
  assertStringIncludes(html, `<link rel="canonical" href="http://127.0.0.1:8088/cursos/estrategia/modulo-1/~${preview}"/>`);
  assert(/\/portal-arquivos\/imagem\/curso\/estrategia\/[0-9a-f]{16}\.png$/.test(ogImage(html)), ogImage(html));
  const course = await (await get(deps().handler, "/cursos/estrategia")).text();
  assertEquals(ogImage(html), ogImage(course));
  assertEquals(JSON.parse(between(html, '<script type="application/ld+json">', "</script>")), { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Escola", item: "http://127.0.0.1:8088/" },
    { "@type": "ListItem", position: 2, name: "Estratégia", item: "http://127.0.0.1:8088/cursos/estrategia" },
    { "@type": "ListItem", position: 3, name: "Boas-vindas", item: `http://127.0.0.1:8088/cursos/estrategia/modulo-1/~${preview}` },
  ] });
  assertStringIncludes(html, '<article class="portal-lesson"><p class="portal-trail"><a href="/cursos/estrategia">Estratégia</a>');
  assertStringIncludes(html, "<h1>Boas-vindas</h1>");
  assertStringIncludes(html, '<div class="portal-player"></div>');
  assertStringIncludes(html, '<div class="portal-description"><p>Comece por aqui.</p></div>');
  assertStringIncludes(html, '<aside class="portal-signup"');
  for (const text of ["Continue o curso", "Crie sua conta ou entre para assistir às aulas fechadas.", `href="/cadastro?returnTo=%2Fapp%2Fcursos%2Festrategia%2Fmodulo-1%2F~${preview}">Criar conta</a>`, 'href="/cursos/estrategia">Ver o curso</a>'])
    assertStringIncludes(html, text);
  assertStringIncludes(html, `["app_portal_lesson",{"p_id":"${preview}"}]`);
  assertEquals(rpcs(requests).sort(), ["app_portal_course", "app_portal_lesson", "app_public_context"]);
  assertEquals(requests.find((r) => r.url.pathname.endsWith("/app_portal_course"))?.body, { p_slug: "estrategia" });
  const text = fixtures();
  text.app_portal_lesson = { ...text.app_portal_lesson, lesson: { id: preview, title: "Leitura", body: "", type: "text", duration_seconds: 0, has_media: false } };
  const plain = await (await get(deps({ data: text }).handler, `/cursos/estrategia/modulo-1/~${preview}`)).text();
  assert(!plain.includes("portal-player") && !plain.includes("portal-description"));
  // Prévia em áudio: a mesma caixa do primeiro quadro do React (`is-audio`, sem o 16:9, com o texto de carregando), para a troca não saltar.
  const audio = fixtures();
  audio.app_portal_lesson = { ...audio.app_portal_lesson, lesson: { id: preview, title: "Boas-vindas", body: "<p>Comece por aqui.</p>", type: "audio", duration_seconds: 300, has_media: true } };
  assertStringIncludes(await (await get(deps({ data: audio }).handler, `/cursos/estrategia/modulo-1/~${preview}`)).text(), '<div class="portal-player is-audio"><p>Preparando a prévia…</p></div><div class="portal-description">');
  assertStringIncludes(plain, '<meta name="description" content="Aula de prévia do curso Estratégia."/>');
  // Sem cadastro aberto, só "Entrar" (ruling 11) e o texto sem "Crie sua conta".
  const closedSignup = fixtures();
  closedSignup.app_public_context = { ...closedSignup.app_public_context, registration_enabled: false };
  const entrar = await (await get(deps({ data: closedSignup }).handler, `/cursos/estrategia/modulo-1/~${preview}`)).text();
  assertStringIncludes(entrar, `<p>Entre para assistir às aulas fechadas.</p><a class="button primary" href="/entrar?returnTo=%2Fapp%2Fcursos%2Festrategia%2Fmodulo-1%2F~${preview}">Entrar</a>`);
  assert(!entrar.includes("Crie sua conta") && !entrar.includes("Criar conta"));
  // O `~` codificado também abre a aula, com o canônico em `~`.
  const encoded = await get(deps().handler, `/cursos/estrategia/modulo-1/%7E${preview}`);
  assertEquals(encoded.status, 200);
  assertStringIncludes(await encoded.text(), `<link rel="canonical" href="http://127.0.0.1:8088/cursos/estrategia/modulo-1/~${preview}"/>`);
  assertEquals((await get(deps().handler, `/cursos/estrategia/modulo-1/%7e${preview}`)).status, 200);
});

Deno.test("portal: aula com slug antigo responde 301 para o endereço canônico", async () => {
  for (const path of [`/cursos/estrategia/modulo-antigo/~${preview}`, `/cursos/curso-antigo/modulo-1/~${preview}`]) {
    const { handler, requests } = deps();
    const res = await get(handler, path);
    assertEquals(res.status, 301, path);
    assertEquals(res.headers.get("location"), `http://127.0.0.1:8088/cursos/estrategia/modulo-1/~${preview}`);
    assert(!rpcs(requests).includes("app_portal_course"));
  }
});

Deno.test("portal: desligado devolve o index.html sem alteração e 404 nos arquivos", async () => {
  const off = { app_portal_catalog: "Portal indisponível.", app_portal_course: "Portal indisponível.", app_portal_lesson: "Portal indisponível.", app_portal_sitemap: "Portal indisponível." };
  for (const path of ["/", "/?q=x", "/cursos/estrategia", `/cursos/estrategia/modulo-1/~${preview}`]) {
    const res = await get(deps({ refusal: off }).handler, path);
    assertEquals(res.status, 200, path);
    assertEquals(res.headers.get("content-type"), "text/html; charset=utf-8");
    assertEquals(await res.text(), shell, path);
  }
  const data = fixtures();
  data.app_portal_cover = null;
  for (const path of ["/sitemap.xml", "/robots.txt", "/portal-arquivos/imagem/catalogo/0123456789abcdef.png", "/portal-arquivos/imagem/curso/estrategia/0123456789abcdef.png", `/portal-arquivos/capa/estrategia/${cover}`]) {
    const { handler, requests } = deps({ data, refusal: off });
    const res = await get(handler, path);
    assertEquals(res.status, 404, path);
    await res.body?.cancel();
    assert(!requests.some((r) => r.url.pathname.startsWith("/storage/")), path);
  }
});

Deno.test("portal: curso ou aula indisponível dá 404 com o index.html e a imagem não toca o Storage", async () => {
  for (const [path, rpc, message] of [["/cursos/estrategia", "app_portal_course", "Curso indisponível."], [`/cursos/estrategia/modulo-1/~${preview}`, "app_portal_lesson", "Aula indisponível."], [`/cursos/estrategia/modulo-1/~${preview}`, "app_portal_course", "Curso indisponível."]]) {
    const res = await get(deps({ refusal: { [rpc]: message } }).handler, path);
    assertEquals(res.status, 404, path);
    const html = await res.text();
    assertStringIncludes(html, '<meta name="robots" content="noindex,nofollow"/>');
    assert(!html.includes("portal-static"));
  }
  const { handler, requests } = deps({ refusal: { app_portal_course: "Curso indisponível." } });
  const res = await get(handler, "/portal-arquivos/imagem/curso/estrategia/0123456789abcdef.png");
  assertEquals(res.status, 404);
  await res.body?.cancel();
  assert(!requests.some((r) => r.url.pathname.startsWith("/storage/")));
  for (const path of ["/cursos/Estrategia", "/cursos/a/b", "/cursos/a/b/~nao-uuid", "/qualquer"]) {
    const other = await get(deps().handler, path);
    assertEquals(other.status, 404, path);
    assertEquals(await other.text(), shell, path);
  }
  const broken = await get(deps({ refusal: { app_portal_course: "permission denied for function app_portal_course" } }).handler, "/cursos/estrategia");
  assertEquals(broken.status, 503);
  await broken.body?.cancel();
});

Deno.test("portal: título, nome e topo com marcação saem escapados no HTML, no JSON-LD e na ilha", async () => {
  const evil = '</script><script>alert(1)</script> & "x"';
  const data = fixtures();
  data.app_public_context = { ...data.app_public_context, name: evil };
  data.app_portal_catalog = { ...data.app_portal_catalog, title: evil, subtitle: evil, items: [{ ...card, title: evil, summary: evil }] };
  data.app_portal_course.course = { ...data.app_portal_course.course, title: evil, summary: evil, description: `<p>${escapeHtml(evil)}</p>` };
  data.app_portal_course.testimonials = [{ stars: 5, comment: evil, name: evil }];
  data.app_portal_lesson = { ...data.app_portal_lesson, lesson: { id: preview, title: evil, body: `<p>${escapeHtml(evil)}</p>`, type: "text", duration_seconds: 0, has_media: false }, course: { slug: "estrategia", title: evil }, module: { slug: "modulo-1", title: evil } };
  for (const path of ["/", "/cursos/estrategia", `/cursos/estrategia/modulo-1/~${preview}`]) {
    const html = await (await get(deps({ data }).handler, path)).text();
    assert(!html.includes("<script>alert(1)"), path);
    assertStringIncludes(between(html, '<script type="application/json" id="portal-data">', "</script>"), "\\u003c/script");
    // O ItemList do catálogo leva só endereços; o Course e o BreadcrumbList levam os nomes.
    if (path !== "/") assertStringIncludes(between(html, '<script type="application/ld+json">', "</script>"), "\\u003c/script");
    assertStringIncludes(html, "<h1>&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;</h1>");
    assertStringIncludes(html, "<title>&lt;/script&gt;");
    assertEquals(JSON.parse(between(html, '<script type="application/json" id="portal-data">', "</script>")).queries[0][1].name, evil);
  }
});

Deno.test("portal: busca com marcação sai escapada no campo, na ilha e na paginação", async () => {
  const data = fixtures(), query = '"><script>alert(1)</script>';
  data.app_portal_catalog = { ...data.app_portal_catalog, items: [], total: 45, page: 2 };
  const html = await (await get(deps({ data }).handler, `/?q=${encodeURIComponent(query)}&page=2`)).text();
  assert(!html.includes("<script>alert(1)") && !html.includes('"><script'));
  assertStringIncludes(html, 'name="q" value="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"');
  assertStringIncludes(between(html, '<script type="application/json" id="portal-data">', "</script>"), '{"p_query":"\\">\\u003cscript>alert(1)\\u003c/script>","p_page":2,"p_sort":"recent"}');
  assertStringIncludes(html, `href="/?q=${new URLSearchParams({ q: query }).toString().slice(2)}&amp;page=1" rel="prev">Página anterior</a>`);
  assertStringIncludes(html, "Nenhum curso corresponde à busca.");
});

Deno.test("portal: origem do index.html que volta para a própria Edge não entra em laço", async () => {
  let runs = 0;
  const loop = deps({ env: { PORTAL_SHELL_URL: "http://127.0.0.1:58521/functions/v1/portal/" }, route: (url, init) =>
    url.href === "http://127.0.0.1:58521/functions/v1/portal/" ? counted(new Request(url, { headers: init.headers, signal: init.signal })) : undefined });
  const counted = (req: Request) => { runs++; return loop.handler(req); };
  const res = await counted(new Request("http://127.0.0.1:58521/functions/v1/portal/"));
  assertEquals(res.status, 503);
  await res.body?.cancel();
  assertEquals(runs, 2);
  const inner = loop.requests.find((r) => r.url.pathname === "/functions/v1/portal/")!;
  assertEquals(inner.headers.get("x-icarus-portal-shell"), "1");
  // O pedido do shell segue o cancelamento do pedido original.
  const aborted = new AbortController();
  const seen: RequestInit[] = [];
  const slow = deps({ route: (url, init) => url.pathname === "/index.html" ? (seen.push(init), new Promise<Response>((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason)))) : undefined });
  const pending = slow.handler(new Request("http://127.0.0.1:58521/functions/v1/portal/", { signal: aborted.signal }));
  await new Promise((resolve) => setTimeout(resolve, 10));
  aborted.abort();
  const cancelled = await pending;
  assertEquals(cancelled.status, 503);
  await cancelled.body?.cancel();
  assertEquals(seen.length, 1);
});

Deno.test("portal: sitemap.xml e robots.txt com o portal ligado", async () => {
  const res = await get(deps().handler, "/sitemap.xml");
  assertEquals([res.status, res.headers.get("content-type")], [200, "application/xml; charset=utf-8"]);
  const xml = await res.text();
  assertEquals([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]), ["http://127.0.0.1:8088/", "http://127.0.0.1:8088/cursos/estrategia", `http://127.0.0.1:8088/cursos/estrategia/modulo-1/~${preview}`]);
  assert(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>') && xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assertStringIncludes(sitemapXml("https://a.b", { courses: [{ slug: "x&y", previews: [] }] }), "<loc>https://a.b/cursos/x%26y</loc>");
  const robots = await get(deps().handler, "/robots.txt");
  assertEquals([robots.status, robots.headers.get("content-type")], [200, "text/plain; charset=utf-8"]);
  assertEquals(await robots.text(), "User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /admin/\nSitemap: http://127.0.0.1:8088/sitemap.xml\n");
  assertEquals(robotsTxt("https://a.b"), "User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /admin/\nSitemap: https://a.b/sitemap.xml\n");
});

Deno.test("portal: index.html com erro, redirecionado ou sem marcadores dá 503 sem seguir o redirecionamento", async () => {
  const broken: [string, Response][] = [
    ["500", new Response("erro", { status: 500 })],
    ["301", new Response(null, { status: 301, headers: { location: "http://127.0.0.1:8088/outro.html" } })],
    ["sem root", new Response(shell.replace('<div id="root"></div>', ""))],
    ["sem robots", new Response(shell.replace('<meta name="robots" content="noindex,nofollow"/>', ""))],
    ["304 sem cópia", new Response(null, { status: 304 })],
  ];
  for (const [label, response] of broken) {
    const { handler, requests } = deps({ route: (url) => url.pathname === "/index.html" ? response : undefined });
    const res = await get(handler, "/");
    assertEquals(res.status, 503, label);
    await res.body?.cancel();
    const shellRequest = requests.find((r) => r.url.pathname === "/index.html")!;
    assertEquals(shellRequest.init.redirect, "manual");
    assert(shellRequest.init.signal instanceof AbortSignal);
    assert(!requests.some((r) => r.url.pathname === "/outro.html"), label);
  }
  const bare = await get(deps({ route: (url) => url.pathname === "/index.html" ? new Response(shell.replace("/>", ">").replace('content="noindex,nofollow"/>', 'content="noindex,nofollow">')) : undefined }).handler, "/");
  assertEquals(bare.status, 200);
  assertStringIncludes(await bare.text(), '<meta name="robots" content="index,follow"/>');
});

Deno.test("portal: index.html revalidado com If-None-Match e cópia reaproveitada no 304", async () => {
  const seen: (string | null)[] = [];
  const route: Route = (url, init) => {
    if (url.href !== "http://shell.test/index.html") return;
    const tag = new Headers(init.headers).get("if-none-match");
    seen.push(tag);
    return tag === '"v1"' ? new Response(null, { status: 304 }) : new Response(shell, { headers: { etag: '"v1"' } });
  };
  const { handler } = deps({ route, env: { PORTAL_SHELL_URL: "http://shell.test/index.html" } });
  const first = await (await get(handler, "/")).text();
  const second = await (await get(handler, "/")).text();
  assertEquals(seen, [null, '"v1"']);
  assertEquals(second, first);
  assertStringIncludes(second, "portal-static");
  // Desligado, o mesmo shell reaproveitado sai sem alteração.
  const off = deps({ route, env: { PORTAL_SHELL_URL: "http://shell.test/index.html" }, refusal: { app_portal_catalog: "Portal indisponível." } });
  assertEquals(await (await get(off.handler, "/")).text(), shell);
});

Deno.test("portal: imagem de compartilhamento na versão atual, 302 na antiga e gerada com as fontes do app", async () => {
  const html = await (await get(deps().handler, "/")).text();
  const current = ogImage(html).match(/([0-9a-f]{16})\.png$/)![1];
  const stale = await get(deps().handler, "/portal-arquivos/imagem/catalogo/0123456789abcdef.png");
  assertEquals(stale.status, 302);
  assertEquals(stale.headers.get("location"), `http://127.0.0.1:8088/portal-arquivos/imagem/catalogo/${current}.png`);
  const stored = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  const hit = deps({ route: (url) => url.pathname === `/storage/v1/object/icarus-brand/share/catalogo-${current}.png` ? new Response(stored) : undefined });
  const res = await get(hit.handler, `/portal-arquivos/imagem/catalogo/${current}.png`);
  assertEquals([res.status, res.headers.get("content-type"), res.headers.get("cache-control")], [200, "image/png", "public, max-age=31536000, immutable"]);
  assertEquals(new Uint8Array(await res.arrayBuffer()), stored);
  assertEquals(hit.requests.filter((r) => r.url.pathname.startsWith("/rest/")).map((r) => [r.url.pathname.slice(13), r.headers.get("apikey")]).sort(), [["app_portal_catalog", "local-public"], ["app_public_context", "local-public"]]);
  assertEquals(hit.requests.find((r) => r.url.pathname.startsWith("/storage/"))?.headers.get("apikey"), "local-test-secret");

  const course = await (await get(deps().handler, "/cursos/estrategia")).text();
  const version = ogImage(course).match(/([0-9a-f]{16})\.png$/)![1];
  const miss = deps({ route: (url, init) => {
    if (url.pathname.startsWith("/storage/v1/object/icarus-brand/share/") && (init.method ?? "GET") === "GET") return json({ statusCode: "404", error: "not_found", message: "Object not found" }, 400);
    if (url.pathname.startsWith("/storage/v1/object/icarus-brand/share/") && init.method === "POST") return json({ Key: "ok" });
    if (url.pathname === "/storage/v1/object/list/icarus-brand") return json([]);
  } });
  const made = await get(miss.handler, `/portal-arquivos/imagem/curso/estrategia/${version}.png`);
  assertEquals(made.status, 200);
  assertEquals(imageSize("image/png", new Uint8Array(await made.arrayBuffer())), { width: 1200, height: 630 });
  assertEquals(miss.requests.find((r) => r.method === "POST" && r.url.pathname.startsWith("/storage/"))?.url.pathname, `/storage/v1/object/icarus-brand/share/curso-estrategia-${version}.png`);
  assert(miss.requests.some((r) => r.url.href === "http://127.0.0.1:8088/brand/Inter-Regular.ttf"));
});

Deno.test("portal: capa do curso público com tipo pela extensão e 404 sem capa", async () => {
  const bytes = new Uint8Array([82, 73, 70, 70]);
  const { handler, requests } = deps({ route: (url) => url.pathname === `/storage/v1/object/icarus-private/course-cover/${cover}/${cover}.webp` ? new Response(bytes) : undefined });
  const res = await get(handler, `/portal-arquivos/capa/estrategia/${cover}`);
  assertEquals([res.status, res.headers.get("content-type"), res.headers.get("cache-control")], [200, "image/webp", "public, max-age=31536000, immutable"]);
  assertEquals(new Uint8Array(await res.arrayBuffer()), bytes);
  const call = requests.find((r) => r.url.pathname.endsWith("/app_portal_cover"))!;
  assertEquals([call.body, call.headers.get("apikey")], [{ p_slug: "estrategia", p_upload_id: cover }, "local-test-secret"]);
  const data = fixtures();
  data.app_portal_cover = null;
  const none = deps({ data });
  const missing = await get(none.handler, `/portal-arquivos/capa/estrategia/${cover}`);
  assertEquals(missing.status, 404);
  await missing.body?.cancel();
  assert(!none.requests.some((r) => r.url.pathname.startsWith("/storage/")));
  for (const [ext, type] of [["png", "image/png"], ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"]]) {
    const typed = fixtures();
    typed.app_portal_cover = `course-cover/${cover}/${cover}.${ext}`;
    const r = await get(deps({ data: typed, route: (url) => url.pathname.startsWith("/storage/") ? new Response(bytes) : undefined }).handler, `/portal-arquivos/capa/estrategia/${cover}`);
    assertEquals(r.headers.get("content-type"), type);
    await r.body?.cancel();
  }
});

Deno.test("portal: só GET e HEAD", async () => {
  const post = await get(deps().handler, "/", "POST");
  assertEquals([post.status, post.headers.get("allow")], [405, "GET, HEAD"]);
  await post.body?.cancel();
  const head = await get(deps().handler, "/", "HEAD");
  assertEquals([head.status, head.headers.get("content-type")], [200, "text/html; charset=utf-8"]);
  assertEquals(await head.text(), "");
});

Deno.test("portal: logo clara pela origem pública do Storage, descrição até 160 caracteres", async () => {
  const data = fixtures(), logo = `logo/light-${cover}.svg`;
  data.app_public_context = { ...data.app_public_context, logo_light: logo };
  data.app_portal_catalog = { ...data.app_portal_catalog, subtitle: "Frase longa ".repeat(20) };
  const html = await (await get(deps({ data, env: { ICARUS_PUBLIC_SUPABASE_URL: "http://127.0.0.1:58521", SUPABASE_URL: "http://kong:8000" } }).handler, "/")).text();
  assertStringIncludes(html, `<a class="portal-brand" href="/"><img class="brand-custom" src="http://127.0.0.1:58521/storage/v1/object/public/icarus-brand/${logo}" alt="Escola"/></a>`);
  const description = html.match(/<meta name="description" content="([^"]+)"/)![1];
  assertEquals([...description].length, 160);
  assert(description.endsWith("…"), description);
  // Origem interna sem https não vai para o HTML: fica o nome.
  assertStringIncludes(await (await get(deps({ data, env: { SUPABASE_URL: "http://kong:8000" } }).handler, "/")).text(), '<a class="portal-brand" href="/"><strong class="installation-name">Escola</strong></a>');
  data.app_public_context = { ...data.app_public_context, logo_light: "../segredo.svg" };
  assertStringIncludes(await (await get(deps({ data }).handler, "/")).text(), '<strong class="installation-name">Escola</strong>');
});

Deno.test("portal: Prateleira com meta, canônico, imagem, ItemList, cartões na marcação do React e ilha", async () => {
  const { handler, requests } = deps({ data: withShelf() });
  const res = await get(handler, "/prateleira");
  assertEquals([res.status, res.headers.get("content-type")], [200, "text/html; charset=utf-8"]);
  const html = await res.text();
  assertStringIncludes(html, "<title>Ferramentas · Escola</title>");
  assertStringIncludes(html, '<meta name="description" content="Indicações da equipe"/>');
  assertStringIncludes(html, '<meta name="robots" content="index,follow"/>');
  assertStringIncludes(html, '<link rel="canonical" href="http://127.0.0.1:8088/prateleira"/>');
  assert(/^http:\/\/127\.0\.0\.1:8088\/portal-arquivos\/imagem\/prateleira\/[0-9a-f]{16}\.png$/.test(ogImage(html)), ogImage(html));
  assertStringIncludes(html, '<meta property="og:image:alt" content="Ferramentas"/>');
  assertEquals(JSON.parse(between(html, '<script type="application/ld+json">', "</script>")), { "@context": "https://schema.org", "@type": "ItemList", name: "Ferramentas", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Organizador", url: "https://github.com/dono/organizador" },
    { "@type": "ListItem", position: 2, name: "Editor", url: "https://exemplo.com.br/editor" },
  ] });
  assertStringIncludes(html, '<div id="portal-static" class="public-layout portal">');
  assertStringIncludes(html, 'href="/entrar?returnTo=%2Fapp%2Fprateleira">Entrar</a>');
  assertStringIncludes(html, '<main id="main" class="public-main portal-main"><div class="shelf" data-tour="shelf"><section class="shelf-hero"><h1>Ferramentas</h1><p>Indicações da equipe</p></section><div class="shelf-tools"><form class="search stitch-search" role="search" aria-label="Buscar itens">');
  assertStringIncludes(html, 'name="q" placeholder="Buscar por nome, uso ou requisito" type="search"');
  // Categorias em ordem alfabética do pt-BR; tipos e níveis na ordem das listas.
  assertStringIncludes(html, '<div class="shelf-filters"><select aria-label="Filtrar por categoria"><option value="">Todas as categorias</option><option value="Automação">Automação</option><option value="Escrita">Escrita</option></select>');
  assertStringIncludes(html, '<select aria-label="Filtrar por tipo"><option value="">Todos os tipos</option><option value="app">App</option><option value="skill">Skill</option><option value="terminal">Terminal</option><option value="library">Biblioteca</option><option value="model">Modelo</option><option value="components">Componentes</option><option value="mcp">MCP</option><option value="plugin">Plugin</option><option value="data">Dados</option><option value="tool">Ferramenta</option></select>');
  assertStringIncludes(html, '<select aria-label="Filtrar por nível"><option value="">Todos os níveis</option><option value="easy">Fácil</option><option value="medium">Médio</option><option value="advanced">Avançado</option></select>');
  assertStringIncludes(html, '<label class="check"><input type="checkbox"/>Sem custo</label><label class="check"><input type="checkbox"/>Só os testados</label></div></div><p class="shelf-count" role="status">Mostrando 2 de 2</p>');
  assertEquals(html.split('class="shelf-card"').length - 1, 2);
  assertEquals(html.split('class="shelf-thumb"').length - 1, 1);
  assertEquals(html.split('src="https://opengraph.githubassets.com/1/dono/organizador"').length - 1, 1);
  assertStringIncludes(html, '<section class="shelf-section" aria-labelledby="shelf-featured"><h2 id="shelf-featured">Comece por estas</h2><ul class="shelf-grid"><li class="shelf-card"><article aria-labelledby="shelf-item-item-a">');
  assertStringIncludes(html, '<p class="shelf-eyebrow"><span>Automação</span><span class="shelf-kind">Ferramenta</span><span class="badge shelf-tested">Testado por mim</span></p>'
    + '<img class="shelf-thumb" src="https://opengraph.githubassets.com/1/dono/organizador" alt="" loading="lazy" width="1200" height="600" referrerpolicy="no-referrer"/>'
    + '<h3 id="shelf-item-item-a">Organizador</h3><p class="shelf-repo">dono/organizador</p><p class="shelf-alternative">Alternativa a Planilhas</p><p class="shelf-description">Organiza as tarefas do dia.</p>'
    + '<div class="shelf-block"><h4>Para que serve</h4><ul><li>Listar</li><li>Lembrar</li></ul></div>'
    + '<div class="shelf-block"><h4>Como começar</h4><pre class="shelf-start">npm i -g organizador\norganizador hoje</pre></div>'
    + '<div class="shelf-block"><h4>Precisa de</h4><ul class="shelf-tags"><li>Fácil</li><li>Node 20</li></ul></div>'
    + '<p class="shelf-meta">Grátis · 1,2 mil estrelas · Última atualização em 20 de nov. de 2026</p><div class="shelf-actions">');
  assertStringIncludes(html, 'href="https://github.com/dono/organizador" target="_blank" rel="noopener noreferrer">');
  assertStringIncludes(html, 'Abrir <span class="sr-only">Organizador, em nova aba</span></a>');
  assertStringIncludes(html, 'Copiar link <span class="sr-only">de Organizador</span></button></span>');
  assertStringIncludes(html, 'Copiar pedido de verificação para a sua IA <span class="sr-only">sobre Organizador</span></button></span><span class="shelf-copied" role="status"></span></div></article></li></ul></section>');
  // B: sem imagem, repositório, alternativa, usos, comandos, requisitos nem números do GitHub.
  assertStringIncludes(html, '<section class="shelf-section" aria-labelledby="shelf-rest"><h2 id="shelf-rest">Outras indicações</h2><ul class="shelf-grid"><li class="shelf-card"><article aria-labelledby="shelf-item-item-b">'
    + '<p class="shelf-eyebrow"><span>Escrita</span><span class="shelf-kind">App</span></p><h3 id="shelf-item-item-b">Editor</h3><p class="shelf-description">Escreve rascunhos.</p>'
    + '<div class="shelf-block"><h4>Precisa de</h4><ul class="shelf-tags"><li>Médio</li></ul></div><p class="shelf-meta">Freemium</p>');
  assertEquals(html.split('<span class="shelf-copied" role="status"></span>').length - 1, 2);
  const island = JSON.parse(between(html, '<script type="application/json" id="portal-data">', "</script>"));
  assertEquals(island.queries.map((q: unknown[]) => q[0]), [["app_public_context", {}], ["app_portal_shelf", {}]]);
  assertStringIncludes(html, '["app_portal_shelf",{}]');
  assertEquals(island.queries[1][1].items.length, 2);
  assertEquals(rpcs(requests).sort(), ["app_portal_shelf", "app_public_context"]);
  assert(requests.every((r) => !r.url.pathname.startsWith("/rest/") || r.headers.get("apikey") === "local-public"), "RPC do visitante com a chave pública");

  // Com consulta: fora do índice, o mesmo canônico e todos os itens (busca e filtros são da página React).
  const query = await (await get(deps({ data: withShelf() }).handler, "/prateleira?q=x&tipo=app")).text();
  assertStringIncludes(query, '<meta name="robots" content="noindex,follow"/>');
  assertStringIncludes(query, '<link rel="canonical" href="http://127.0.0.1:8088/prateleira"/>');
  assertStringIncludes(query, "Mostrando 2 de 2");
  assertStringIncludes(query, '["app_portal_shelf",{}]');
  const slash = await get(deps({ data: withShelf() }).handler, "/prateleira/");
  assertEquals(slash.status, 200);
  const slashed = await slash.text();
  assertStringIncludes(slashed, '<link rel="canonical" href="http://127.0.0.1:8088/prateleira"/>');
  assertStringIncludes(slashed, 'content="index,follow"');
});

Deno.test("portal: Prateleira sem frase, sem destaque e sem itens publicados", async () => {
  const data = withShelf();
  data.app_portal_shelf = { ...data.app_portal_shelf, intro: "", items: [{ ...editor, cost: "paid", category_id: null }] };
  const html = await (await get(deps({ data }).handler, "/prateleira")).text();
  assertStringIncludes(html, '<p class="shelf-eyebrow"><span class="shelf-kind">App</span></p>');
  assertStringIncludes(html, '<p class="shelf-meta">Pago</p>');
  assertStringIncludes(html, '<meta name="description" content="Ferramentas de Escola."/>');
  assertStringIncludes(html, '<section class="shelf-hero"><h1>Ferramentas</h1></section>');
  assertStringIncludes(html, '<h2 id="shelf-rest">Indicações</h2>');
  assert(!html.includes("shelf-featured") && !html.includes("shelf-thumb"));
  assertStringIncludes(html, "Mostrando 1 de 1");
  // Sem itens, como o React: só o topo e o vazio, sem busca, filtros nem contador.
  data.app_portal_shelf = { ...data.app_portal_shelf, intro: "Indicações da equipe", categories: [], items: [] };
  const empty = await (await get(deps({ data }).handler, "/prateleira")).text();
  assertStringIncludes(empty, '<div class="shelf" data-tour="shelf"><section class="shelf-hero"><h1>Ferramentas</h1><p>Indicações da equipe</p></section><div class="empty">');
  assertStringIncludes(empty, "<div><p>Nenhum item publicado ainda.</p></div></div></div></main>");
  for (const absent of ["shelf-tools", "shelf-count", "shelf-section", "Mostrando"]) assert(!empty.includes(absent), absent);
  assertEquals(JSON.parse(between(empty, '<script type="application/ld+json">', "</script>")).itemListElement, []);
});

Deno.test("portal: item fora do GitHub com prévia traz a imagem do Storage no mesmo quadro do React", async () => {
  const path = "shelf/0123456789abcdef-01234567.webp";
  const data = withShelf();
  data.app_portal_shelf = { ...data.app_portal_shelf, items: [organizer, { ...editor, preview_path: path }, { ...editor, id: "item-c", name: "Robô", preview_path: "logo/light-11111111-1111-4111-8111-111111111111.png" }] };
  const html = await (await get(deps({ data }).handler, "/prateleira")).text();
  assertStringIncludes(html, '<p class="shelf-eyebrow"><span>Escrita</span><span class="shelf-kind">App</span></p>'
    + `<img class="shelf-thumb" src="http://127.0.0.1:58521/storage/v1/object/public/icarus-brand/${path}" alt="" loading="lazy" width="1200" height="600" referrerpolicy="no-referrer"/>`
    + '<h3 id="shelf-item-item-b">Editor</h3><p class="shelf-description">');
  // Caminho de outro prefixo do bucket não vira imagem; o do GitHub continua o mesmo.
  assertEquals(html.split('class="shelf-thumb"').length - 1, 2);
  assertStringIncludes(html, '<img class="shelf-thumb" src="https://opengraph.githubassets.com/1/dono/organizador"');
  // Sem origem pública https (nem loopback no modo local), sem imagem, como a logo.
  const hosted = await (await get(deps({ data, env: { ICARUS_MODE: "production" } }).handler, "/prateleira")).text();
  assertEquals(hosted.split('class="shelf-thumb"').length - 1, 1);
  const configured = await (await get(deps({ data, env: { ICARUS_MODE: "production", SUPABASE_PUBLIC_URL: "https://projeto.supabase.co" } }).handler, "/prateleira")).text();
  assertStringIncludes(configured, `<img class="shelf-thumb" src="https://projeto.supabase.co/storage/v1/object/public/icarus-brand/${path}"`);
});

Deno.test("portal: Prateleira desligada dá 404 com o index.html, portal desligado devolve o index.html com 200 e a imagem não toca o Storage", async () => {
  const res = await get(deps({ data: withShelf(), refusal: { app_portal_shelf: "Prateleira indisponível." } }).handler, "/prateleira");
  assertEquals(res.status, 404);
  const html = await res.text();
  assertStringIncludes(html, '<meta name="robots" content="noindex,nofollow"/>');
  assert(!html.includes("portal-static"));
  for (const refusal of [{ app_portal_shelf: "Prateleira indisponível." }, { app_portal_shelf: "Portal indisponível." }]) {
    const { handler, requests } = deps({ data: withShelf(), refusal });
    const image = await get(handler, "/portal-arquivos/imagem/prateleira/0123456789abcdef.png");
    assertEquals(image.status, 404, refusal.app_portal_shelf);
    await image.body?.cancel();
    assert(!requests.some((r) => r.url.pathname.startsWith("/storage/")), refusal.app_portal_shelf);
  }
  for (const path of ["/prateleira", "/prateleira/", "/prateleira?q=x"]) {
    const off = await get(deps({ data: withShelf(), refusal: { app_portal_shelf: "Portal indisponível." } }).handler, path);
    assertEquals(off.status, 200, path);
    assertEquals(await off.text(), shell, path);
  }
  for (const path of ["/prateleira/x", "/Prateleira", "/prateleiras"]) {
    const other = await get(deps({ data: withShelf() }).handler, path);
    assertEquals(other.status, 404, path);
    assertEquals(await other.text(), shell, path);
  }
});

Deno.test("portal: Cursos e o nome da Prateleira no topo das páginas do portal, com aria-current só no endereço exato", async () => {
  const links = (current: string, name = "Ferramentas") => `</a><nav class="portal-links" aria-label="Seções do portal"><a href="/"${current === "catalog" ? ' aria-current="page"' : ""}>Cursos</a>`
    + `<a href="/prateleira"${current === "shelf" ? ' aria-current="page"' : ""}>${name}</a></nav><nav class="portal-actions" aria-label="Acesso">`;
  const pages = [["/", "catalog"], ["/?q=x", "catalog"], ["/cursos/estrategia", ""], [`/cursos/estrategia/modulo-1/~${preview}`, ""], ["/prateleira", "shelf"], ["/prateleira/", "shelf"]];
  for (const [path, current] of pages) {
    const html = await (await get(deps({ data: withShelf() }).handler, path)).text();
    assertStringIncludes(html, links(current), path);
    assertEquals(html.split('aria-current="page"').length - 1, current ? 1 : 0, path);
  }
  // Sem o nome no contexto, o rótulo padrão, como shelfLabel no React.
  const unnamed = withShelf();
  unnamed.app_public_context = { ...unnamed.app_public_context, shelf_name: null };
  assertStringIncludes(await (await get(deps({ data: unnamed }).handler, "/")).text(), links("catalog", "Prateleira"));
  const off = fixtures();
  for (const modules of [{}, { shelf: false }, undefined]) {
    off.app_public_context = { ...off.app_public_context, modules, shelf_name: null };
    for (const [path] of pages) assert(!(await (await get(deps({ data: off }).handler, path)).text()).includes("portal-links"), `${path} ${JSON.stringify(modules)}`);
  }
});

Deno.test("portal: nome da Prateleira e do item com marcação saem escapados no HTML, no JSON-LD e na ilha", async () => {
  const evil = '</script><b>&"', item = "<img src=x onerror=alert(1)>";
  const data = withShelf();
  data.app_public_context = { ...data.app_public_context, shelf_name: evil };
  data.app_portal_shelf = { ...data.app_portal_shelf, name: evil, intro: evil, categories: [{ id: "cat-automacao", name: item }],
    items: [{ ...organizer, name: item, url: 'https://exemplo.com.br/a?b=1&c="2"', description: evil, alternative_to: item, uses: [item], getting_started: evil,
      requirements: [item], github: { repo: "dono/organizador", stars: 1, pushed_at: null } }] };
  for (const path of ["/", "/prateleira"]) {
    const html = await (await get(deps({ data }).handler, path)).text();
    assert(!html.includes("<b>&") && !html.includes("<img src=x"), path);
    assertStringIncludes(html, '<a href="/prateleira"', path);
    assertStringIncludes(html, ">&lt;/script&gt;&lt;b&gt;&amp;&quot;</a></nav>", path);
  }
  const html = await (await get(deps({ data }).handler, "/prateleira")).text();
  assertStringIncludes(html, "<title>&lt;/script&gt;&lt;b&gt;&amp;&quot; · Escola</title>");
  assertStringIncludes(html, "<h1>&lt;/script&gt;&lt;b&gt;&amp;&quot;</h1>");
  assertStringIncludes(html, '<h3 id="shelf-item-item-a">&lt;img src=x onerror=alert(1)&gt;</h3>');
  assertStringIncludes(html, '<pre class="shelf-start">&lt;/script&gt;&lt;b&gt;&amp;&quot;</pre>');
  assertStringIncludes(html, '<p class="shelf-description">&lt;/script&gt;&lt;b&gt;&amp;&quot;</p>');
  assertStringIncludes(html, '<a class="button primary" href="https://exemplo.com.br/a?b=1&amp;c=&quot;2&quot;" target="_blank"');
  assertStringIncludes(html, '<option value="&lt;img src=x onerror=alert(1)&gt;">');
  assertStringIncludes(html, '<p class="shelf-meta">Grátis · 1 estrela</p>');
  const island = between(html, '<script type="application/json" id="portal-data">', "</script>");
  const ld = between(html, '<script type="application/ld+json">', "</script>");
  assertStringIncludes(island, "\\u003c/script");
  assertStringIncludes(ld, "\\u003c/script");
  assertStringIncludes(ld, "\\u003cimg src=x");
  assertEquals(JSON.parse(island).queries[1][1].name, evil);
  assertEquals(JSON.parse(ld).itemListElement[0].name, item);
});

Deno.test("portal: sitemap.xml com a Prateleira logo depois da raiz só com shelf verdadeiro", async () => {
  const data = fixtures();
  data.app_portal_sitemap = { ...data.app_portal_sitemap, shelf: true };
  const locs = async () => [...(await (await get(deps({ data }).handler, "/sitemap.xml")).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assertEquals(await locs(), ["http://127.0.0.1:8088/", "http://127.0.0.1:8088/prateleira", "http://127.0.0.1:8088/cursos/estrategia", `http://127.0.0.1:8088/cursos/estrategia/modulo-1/~${preview}`]);
  data.app_portal_sitemap = { ...data.app_portal_sitemap, shelf: false };
  assert(!(await locs()).includes("http://127.0.0.1:8088/prateleira"));
  assertEquals(sitemapXml("https://a.b", { courses: [] }), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>https://a.b/</loc></url>\n</urlset>\n');
});

Deno.test("portal: imagem da Prateleira na versão atual pela chave prateleira e 302 na antiga", async () => {
  const html = await (await get(deps({ data: withShelf() }).handler, "/prateleira")).text();
  const current = ogImage(html).match(/([0-9a-f]{16})\.png$/)![1];
  const stale = await get(deps({ data: withShelf() }).handler, "/portal-arquivos/imagem/prateleira/0123456789abcdef.png");
  assertEquals(stale.status, 302);
  assertEquals(stale.headers.get("location"), `http://127.0.0.1:8088/portal-arquivos/imagem/prateleira/${current}.png`);
  await stale.body?.cancel();
  const stored = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  const hit = deps({ data: withShelf(), route: (url) => url.pathname === `/storage/v1/object/icarus-brand/share/prateleira-${current}.png` ? new Response(stored) : undefined });
  const res = await get(hit.handler, `/portal-arquivos/imagem/prateleira/${current}.png`);
  assertEquals([res.status, res.headers.get("content-type"), res.headers.get("cache-control")], [200, "image/png", "public, max-age=31536000, immutable"]);
  assertEquals(new Uint8Array(await res.arrayBuffer()), stored);
  assertEquals(rpcs(hit.requests).sort(), ["app_portal_shelf", "app_public_context"]);
  const renamed = withShelf();
  renamed.app_portal_shelf = { ...renamed.app_portal_shelf, intro: "Outra frase" };
  assertNotEquals(ogImage(await (await get(deps({ data: renamed }).handler, "/prateleira")).text()), ogImage(html));
});

Deno.test("portal: rótulos, estrelas, data e imagem da Prateleira iguais aos de src/shelf.ts", () => {
  assertEquals([starsText(1), starsText(950), starsText(1240)], ["1 estrela", "950 estrelas", "1,2 mil estrelas"]);
  assertEquals(pushedText("2026-11-20T12:00:00Z"), "Última atualização em 20 de nov. de 2026");
  assertEquals(githubImage("dono/organizador"), "https://opengraph.githubassets.com/1/dono/organizador");
});
