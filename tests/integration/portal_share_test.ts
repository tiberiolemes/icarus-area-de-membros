import { assert, assertEquals, assertNotEquals, assertRejects } from "jsr:@std/assert@1.0.19";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import type { Dependencies } from "../../supabase/functions/_shared/client.ts";
import { imageSize } from "../../supabase/functions/_shared/files.ts";
import { HttpError } from "../../supabase/functions/_shared/http.ts";
import { renderShare, shareFacts, shareFonts, shareImage, shareLines, shareLogo, shareSvg, shareVersion, type ShareCard } from "../../supabase/functions/portal/share.ts";

const files: Record<string, Uint8Array> = {
  "/brand/Inter-Regular.ttf": await Deno.readFile("public/brand/Inter-Regular.ttf"),
  "/brand/Inter-SemiBold.ttf": await Deno.readFile("public/brand/Inter-SemiBold.ttf"),
};
const card: ShareCard = { name: "Escola Exemplo", title: "Estratégia de cursos digitais", description: "Do posicionamento à primeira turma vendida.", facts: ["12 aulas", "3 h 20 min"], color: "#1d4ed8", logo: null };
const logo = "logo/dark-11111111-1111-4111-8111-111111111111";
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
type Route = (url: URL, init: RequestInit) => Response | undefined;
function deps(route: Route = () => undefined) {
  const requests: { url: URL; method: string; headers: Headers; body: unknown }[] = [];
  const fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push({ url, method: init.method ?? "GET", headers: new Headers(init.headers), body: init.body });
    const routed = route(url, init); if (routed) return routed;
    if (files[url.pathname]) return new Response(files[url.pathname].slice());
    throw Error(`Pedido inesperado: ${init.method ?? "GET"} ${url.pathname}`);
  }) as typeof globalThis.fetch;
  const d: Dependencies = { env: () => undefined, fetch, client: createClient };
  const admin = createClient("http://127.0.0.1:58521", "local-test-secret", { auth: { persistSession: false }, global: { fetch } });
  return { d, admin, requests };
}
const base = new URL("http://127.0.0.1:8088");
const png = async (value: ShareCard) => renderShare(value, await shareFonts(deps().d, base));

Deno.test("share: linhas quebram só entre palavras, sem linha vazia e com reticências ao cortar", () => {
  const lines = shareLines("Um título muito longo ".repeat(6), 26, 3);
  assertEquals(lines.length, 3);
  for (const line of lines) assert(line.trim() && [...line].length <= 26, line);
  assert(lines[2].endsWith("…"), lines[2]);
  for (const line of lines) for (const word of line.replace("…", "").split(" ")) assert(["Um", "título", "muito", "longo"].includes(word), word);
  assertEquals(shareLines("", 60, 1), []);
  assertEquals(shareLines(" \n\u200b\u0000 ", 60, 1), []);
  assertEquals(shareLines("Curso curto", 26, 3), ["Curso curto"]);
  // A pontuação antes do corte sai, e a palavra maior que a linha é cortada.
  assertEquals(shareLines("Primeira parte, segunda parte", 20, 1), ["Primeira parte…"]);
  assertEquals(shareLines("Supercalifragilisticexpialidoso fim", 10, 2), ["Supercali…", "fim"]);
  assertEquals(shareLines("Antes\u0007\u0085 depois\u202e\ufffe", 60, 1), ["Antes depois"]);
});

Deno.test("share: números nos formatos do catálogo, sem zero e sem nota abaixo de 5 avaliações", () => {
  const rating = { average: 4.8, count: 23 };
  assertEquals(shareFacts({ lesson_count: 12, duration_seconds: 12000, rating }), ["12 aulas", "3 h 20 min", "Nota 4,8 · 23 avaliações"]);
  assertEquals(shareFacts({ lesson_count: 12, duration_seconds: 12000, rating: null }), ["12 aulas", "3 h 20 min"]);
  assertEquals(shareFacts({ lesson_count: 1, duration_seconds: 0 }), ["1 aula"]);
  assertEquals(shareFacts({ course_count: 8 }), ["8 cursos"]);
  assertEquals(shareFacts({ course_count: 1, lesson_count: 0, duration_seconds: 2400 }), ["1 curso", "40 min"]);
  assertEquals(shareFacts({ duration_seconds: 3600, rating: { average: 5, count: 1234 } }), ["1 h", "Nota 5,0 · 1.234 avaliações"]);
});

Deno.test("share: SVG escapa o texto, troca a logo pelo nome e omite a descrição vazia", () => {
  const svg = shareSvg({ ...card, name: "Escola </script> & cia", title: 'A & B <c> "d"', description: "Antes\u0000 depois\u001b" });
  assert(svg.includes("A &amp; B &lt;c&gt; &quot;d&quot;"), svg);
  assert(svg.includes("Escola &lt;/script&gt; &amp; cia"));
  assert(svg.includes("Antes depois"));
  assert(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(svg));
  assert(svg.includes('width="1200" height="630"'));
  assert(svg.includes('fill="#1d4ed8"'));
  assert(svg.includes("12 aulas  ·  3 h 20 min"));
  assert(!svg.includes("<image"));
  const withLogo = shareSvg({ ...card, logo: { type: "image/svg+xml", bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>') } });
  assert(withLogo.includes('href="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4="'));
  assert(!withLogo.includes("Escola Exemplo"));
  assert(shareSvg(card).includes('font-size="30"'));
  assert(!shareSvg({ ...card, description: "" }).includes('font-size="30"'));
  assert(!shareSvg({ ...card, facts: [] }).includes('font-size="28"'));
});

Deno.test("share: título longo, sem descrição, sem logo e sem nota cabe em 1200 × 630", async () => {
  const long = { ...card, title: "Uma formação completíssima sobre estratégia de cursos digitais para quem quer vender a primeira turma ainda este ano", description: "", facts: shareFacts({ lesson_count: 3, duration_seconds: 600, rating: null }) };
  const titles = [...shareSvg(long).matchAll(/<text[^>]*font-size="64"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assertEquals(titles.length, 3);
  assert(titles[2].endsWith("…") && titles.every((line) => line.trim()), titles.join("|"));
  assertEquals(imageSize("image/png", await png(long)), { width: 1200, height: 630 });
});

Deno.test("share: PNG de 1200 × 630 desenhado com a fonte e com a logo", async () => {
  const full = await png(card);
  assertEquals(imageSize("image/png", full), { width: 1200, height: 630 });
  assert(full.length < 512000, String(full.length));
  assertNotEquals(await png({ ...card, title: "" }), full);
  const square = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/></svg>';
  assertNotEquals(await png({ ...card, logo: { type: "image/svg+xml", bytes: new TextEncoder().encode(square) } }), full);
});

Deno.test("share: versão muda com o conteúdo e com a logo", async () => {
  const version = await shareVersion(card, null);
  assert(/^[0-9a-f]{16}$/.test(version), version);
  assertEquals(await shareVersion({ ...card }, null), version);
  for (const changed of [{ ...card, title: "Outro" }, { ...card, color: "#000000" }, { ...card, facts: ["12 aulas"] }]) assertNotEquals(await shareVersion(changed, null), version);
  assertNotEquals(await shareVersion(card, `${logo}.svg`), version);
});

Deno.test("share: fontes vêm do app uma vez e falham com 503", async () => {
  const { d, requests } = deps();
  const fonts = await shareFonts(d, new URL("http://127.0.0.1:8090"));
  assertEquals(fonts.length, 2);
  await shareFonts(d, new URL("http://127.0.0.1:8090"));
  assertEquals(requests.map((r) => r.url.href), ["http://127.0.0.1:8090/brand/Inter-Regular.ttf", "http://127.0.0.1:8090/brand/Inter-SemiBold.ttf"]);
  // O fallback do app responde 200 com o index.html para arquivo ausente.
  for (const route of [() => new Response("ausente", { status: 404 }), () => new Response("<!doctype html>", { headers: { "content-type": "text/html" } })]) {
    const error = await assertRejects(() => shareFonts(deps(route).d, new URL("http://127.0.0.1:8091")), HttpError);
    assertEquals([error.status, error.code], [503, "SERVICE_UNAVAILABLE"]);
  }
  assertEquals((await shareFonts(deps().d, new URL("http://127.0.0.1:8091"))).length, 2);
});

Deno.test("share: busca das fontes não segue redirecionamento, tem prazo e uma falha não fica no cache", async () => {
  const seen: RequestInit[] = [];
  let fail = true;
  const fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    seen.push(init);
    if (fail) throw new DOMException("prazo esgotado", "TimeoutError");
    return new Response(files[new URL(String(input)).pathname].slice());
  }) as typeof globalThis.fetch;
  const d: Dependencies = { env: () => undefined, fetch, client: createClient };
  const error = await assertRejects(() => shareFonts(d, new URL("http://127.0.0.1:8092")), HttpError);
  assertEquals(error.status, 503);
  assert(seen.every((init) => init.redirect === "error" && init.signal instanceof AbortSignal && !init.signal.aborted));
  fail = false;
  assertEquals((await shareFonts(d, new URL("http://127.0.0.1:8092"))).length, 2);
  assertEquals(seen.length, 4);
});

// Só o cabeçalho: assinatura e IHDR com largura e altura, o que imageSize lê.
function pngHeader(width: number, height: number) {
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

Deno.test("share: logo só em SVG ou PNG do caminho da marca e dentro dos limites do desenho", async () => {
  const dark = (n: number, ext: string) => `logo/dark-${String(n).repeat(8)}-1111-4111-8111-111111111111.${ext}`;
  const stored: Record<string, BodyInit> = {
    [dark(1, "svg")]: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 10"><rect width="40" height="10" fill="#fff"/><script>alert(1)</script></svg>',
    [dark(2, "svg")]: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 10">${'<rect width="1" height="1"/>'.repeat(1800)}</svg>`,
    [dark(3, "svg")]: "<svg/>",
    [dark(1, "png")]: pngHeader(2048, 512),
    [dark(2, "png")]: pngHeader(2049, 512),
    [dark(3, "png")]: pngHeader(4096, 4096),
    [dark(4, "png")]: "não é PNG, mas tem mais de trinta bytes de conteúdo",
  };
  const { admin, requests } = deps((url) => {
    const path = url.pathname.replace("/storage/v1/object/icarus-brand/", "");
    return stored[path] ? new Response(stored[path]) : url.pathname.includes("/logo/") ? json({ statusCode: "404", error: "not_found", message: "Object not found" }, 400) : undefined;
  });
  for (const path of [null, `${logo}.webp`, "logo/light-11111111-1111-4111-8111-111111111111.svg", "share/catalogo-0000000000000000.png", `${logo}.svg/../x.svg`]) assertEquals(await shareLogo(admin, path), null);
  assertEquals(requests.length, 0);
  // O SVG passa pela mesma normalização do envio: sai sem script e recortado.
  const svg = await shareLogo(admin, dark(1, "svg"));
  assertEquals(svg?.type, "image/svg+xml");
  const text = new TextDecoder().decode(svg?.bytes);
  assert(text.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') && !text.includes("script"), text);
  assertEquals(requests[0].url.pathname, `/storage/v1/object/icarus-brand/${dark(1, "svg")}`);
  assertEquals(await shareLogo(admin, dark(2, "svg")), null);
  assertEquals(await shareLogo(admin, dark(3, "svg")), null);
  assertEquals(await shareLogo(admin, dark(1, "png")), { type: "image/png", bytes: pngHeader(2048, 512) });
  for (const n of [2, 3, 4]) assertEquals(await shareLogo(admin, dark(n, "png")), null, String(n));
  assertEquals(await shareLogo(admin, dark(5, "png")), null);
});

Deno.test("share: imagem guardada é servida sem gerar; ausente é gerada, guardada e as antigas saem", async () => {
  const version = await shareVersion(card, `${logo}.svg`);
  const stored = new Uint8Array([137, 80, 78, 71]);
  const hit = deps((url) => url.pathname === `/storage/v1/object/icarus-brand/share/curso-estrategia-${version}.png` ? new Response(stored) : undefined);
  assertEquals(await shareImage(hit.d, hit.admin, "curso-estrategia", version, card, `${logo}.svg`, base), stored);
  assertEquals(hit.requests.map((r) => `${r.method} ${r.url.pathname}`), [`GET /storage/v1/object/icarus-brand/share/curso-estrategia-${version}.png`]);

  for (const conflict of [false, true]) {
    const miss = deps((url, init) => {
      if (url.pathname === `/storage/v1/object/icarus-brand/${logo}.svg`) return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 1"><rect width="4" height="1" fill="#fff"/></svg>');
      if (url.pathname.startsWith("/storage/v1/object/icarus-brand/share/") && (init.method ?? "GET") === "GET") return json({ statusCode: "404", error: "not_found", message: "Object not found" }, 400);
      if (url.pathname.startsWith("/storage/v1/object/icarus-brand/share/") && init.method === "POST") return conflict ? json({ statusCode: "409", error: "Duplicate", message: "The resource already exists" }, 400) : json({ Key: "icarus-brand/share" });
      if (url.pathname === "/storage/v1/object/list/icarus-brand") return json(["curso-estrategia-0000000000000000.png", `curso-estrategia-${version}.png`, "curso-estrategia-avancada-1111111111111111.png", "curso-estrategia-rascunho.png"].map((name) => ({ name, id: name })));
      if (url.pathname === "/storage/v1/object/icarus-brand" && init.method === "DELETE") return json([]);
    });
    const bytes = await shareImage(miss.d, miss.admin, "curso-estrategia", version, card, `${logo}.svg`, base);
    assertEquals(imageSize("image/png", bytes), { width: 1200, height: 630 });
    const sent = miss.requests.find((r) => r.method === "POST" && r.url.pathname.includes("/object/icarus-brand/share/"))!;
    assertEquals(sent.url.pathname, `/storage/v1/object/icarus-brand/share/curso-estrategia-${version}.png`);
    assertEquals([sent.headers.get("content-type"), sent.headers.get("cache-control"), sent.headers.get("x-upsert")], ["image/png", "max-age=31536000", "false"]);
    assertEquals(sent.body, bytes);
    const listed = miss.requests.find((r) => r.url.pathname.endsWith("/object/list/icarus-brand"))!;
    assertEquals([JSON.parse(String(listed.body)).prefix, JSON.parse(String(listed.body)).search], ["share", "curso-estrategia-"]);
    const removed = miss.requests.find((r) => r.method === "DELETE")!;
    assertEquals(JSON.parse(String(removed.body)), { prefixes: ["share/curso-estrategia-0000000000000000.png"] });
  }

  const broken = deps((url, init) => url.pathname.includes("/share/") ? json({ statusCode: init.method === "POST" ? "500" : "404", error: "x", message: "x" }, init.method === "POST" ? 500 : 400) : undefined);
  const error = await assertRejects(() => shareImage(broken.d, broken.admin, "catalogo", version, card, null, base), HttpError);
  assertEquals(error.status, 503);
  assert(!broken.requests.some((r) => r.method === "DELETE"));
});

Deno.test("share: contagem de itens da Prateleira", () => {
  assertEquals(shareFacts({ item_count: 12 }), ["12 itens"]);
  assertEquals(shareFacts({ item_count: 1 }), ["1 item"]);
  assertEquals(shareFacts({ item_count: 0 }), []);
});
