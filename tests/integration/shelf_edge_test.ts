import { assert, assertEquals, assertMatch } from "jsr:@std/assert@1.0.19";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import type { Dependencies } from "../../supabase/functions/_shared/client.ts";
import { createHandler } from "../../supabase/functions/shelf/index.ts";
import { allowedUrl, imageCandidates } from "../../supabase/functions/shelf/preview.ts";

const json = (value: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", ...headers } });
// O fetch de verdade preenche `url` com o endereço final, depois dos redirecionamentos; a resposta falsa precisa dele.
const at = (response: Response, url: string) => Object.defineProperty(response, "url", { value: url });
const repo = (stars: number, pushed_at: string | null = "2026-11-20T10:00:00Z") => ({ stargazers_count: stars, pushed_at, full_name: "x/y" });
const item = (n: number, name = `dono/repo-${n}`) => ({ id: `0000000${n}-0000-4000-8000-000000000000`, repo: name });
type Reply = Response | (() => Response | Promise<Response>);
type Previews = { items: { id: string; url: string; path: string | null }[]; trash: string[] };

function deps({ claim = [], github = {}, env = {}, refuse, previews = { items: [], trash: [] }, sites = {}, storage = {}, refusePreview, failSave, failGithubSave, failPreviewClaim, dns = {}, resolver }: {
  claim?: { id: string; repo: string }[]; github?: Record<string, Reply>; env?: Record<string, string>; refuse?: string;
  previews?: Previews; sites?: Record<string, Reply>; storage?: { upload?: () => Response; remove?: () => Response }; refusePreview?: string; failSave?: () => Response;
  failGithubSave?: () => Response; failPreviewClaim?: () => Response; dns?: Record<string, string[]>; resolver?: Dependencies["resolveDns"] | null;
} = {}) {
  const requests: { url: URL; headers: Headers; init: RequestInit }[] = [];
  const lookups: string[] = [];
  const saves: unknown[] = [];
  const previewSaves: { p_results: Record<string, unknown>[]; p_removed: string[] }[] = [];
  const values: Record<string, string> = { SUPABASE_URL: "http://127.0.0.1:58521", SUPABASE_ANON_KEY: "local-public", SUPABASE_SERVICE_ROLE_KEY: "local-test-secret", APP_ORIGIN: "http://127.0.0.1:8088", ICARUS_MODE: "local", ...env };
  const fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push({ url, headers: new Headers(init.headers), init });
    if (url.href === "http://127.0.0.1:58521/rest/v1/rpc/app_shelf_github_claim")
      return refuse ? json({ code: "P0001", message: refuse, details: null, hint: null }, 400) : json(claim);
    if (url.href === "http://127.0.0.1:58521/rest/v1/rpc/app_shelf_github_save") {
      const body = JSON.parse(String(init.body)) as { p_results: Record<string, unknown>[] };
      saves.push(body);
      if (failGithubSave) return failGithubSave();
      return json(body.p_results.filter((r) => !r.retry).length);
    }
    if (url.href === "http://127.0.0.1:58521/rest/v1/rpc/app_shelf_preview_claim")
      return failPreviewClaim ? failPreviewClaim() : refusePreview ? json({ code: "P0001", message: refusePreview, details: null, hint: null }, 400) : json(previews);
    if (url.href === "http://127.0.0.1:58521/rest/v1/rpc/app_shelf_preview_save") {
      const body = JSON.parse(String(init.body));
      previewSaves.push(body);
      if (failSave) return failSave();
      // Como o banco: conta o item cujo caminho mudou.
      return json(body.p_results.filter((r: Record<string, unknown>) => "path" in r && r.path !== previews.items.find((i) => i.id === r.id)?.path).length);
    }
    if (url.pathname.startsWith("/storage/v1/object/icarus-brand/shelf/") && init.method === "POST") return storage.upload?.() ?? json({ Key: `icarus-brand${url.pathname.slice(31)}` });
    if (url.pathname === "/storage/v1/object/icarus-brand" && init.method === "DELETE") return storage.remove?.() ?? json([]);
    const reply = url.origin === "https://api.github.com" ? github[url.pathname.replace(/^\/repos\//, "")] : sites[url.href];
    if (reply) { const response = await (typeof reply === "function" ? reply() : reply); return response.url ? response : at(response, url.href); }
    throw Error(`Pedido inesperado: ${init.method ?? "GET"} ${url.href}`);
  }) as typeof globalThis.fetch;
  // DNS falso: o nome de `dns` responde os endereços dele, e outro nome, um IPv4 público. Tipo sem endereço recusa com NotFound, como o Deno.
  const resolveDns = (name: string, type: "A" | "AAAA") => {
    lookups.push(`${type} ${name}`);
    const found = (dns[name] ?? ["93.184.215.14"]).filter((ip) => ip.includes(":") === (type === "AAAA"));
    return found.length ? Promise.resolve(found) : Promise.reject(new Deno.errors.NotFound(`no records found for ${name}`));
  };
  const d: Dependencies = { env: (name) => values[name], fetch, client: createClient, resolveDns: resolver === null ? undefined : resolver ?? resolveDns };
  const post = (body?: string) => createHandler(d)(new Request("http://127.0.0.1:58521/functions/v1/shelf", { method: "POST", body }));
  const outside = () => requests.filter((r) => !["http://127.0.0.1:58521", "https://api.github.com"].includes(r.url.origin));
  const uploads = () => requests.filter((r) => r.url.pathname.startsWith("/storage/v1/object/icarus-brand/shelf/"));
  const removals = () => requests.filter((r) => r.url.pathname === "/storage/v1/object/icarus-brand" && r.init.method === "DELETE").map((r) => JSON.parse(String(r.init.body)).prefixes);
  return { post, requests, saves, previewSaves, outside, uploads, removals, lookups, github: () => requests.filter((r) => r.url.origin === "https://api.github.com") };
}

Deno.test("shelf: sem item vencido, não chama o GitHub", async () => {
  const { post, requests, saves, github } = deps();
  const res = await post("não é JSON");
  assertEquals([res.status, await res.json()], [200, { updated: 0 }]);
  assertEquals(github(), []);
  assertEquals(saves, []);
  assertEquals(requests.map((r) => r.url.pathname), ["/rest/v1/rpc/app_shelf_github_claim", "/rest/v1/rpc/app_shelf_preview_claim"]);
});

Deno.test("shelf: grava estrelas e data, com e sem token", async () => {
  for (const [env, authorization] of [[{}, null], [{ GITHUB_TOKEN: "x" }, "Bearer x"]] as const) {
    const { post, requests, saves, github } = deps({ env, claim: [{ id: item(1).id, repo: "dono/organizador" }], github: { "dono/organizador": json(repo(1234)) } });
    const res = await post();
    assertEquals([res.status, await res.json()], [200, { updated: 1 }]);
    assertEquals(saves, [{ p_results: [{ id: item(1).id, repo: "dono/organizador", stars: 1234, pushed_at: "2026-11-20T10:00:00Z" }] }]);
    const [call] = github();
    assertEquals(github().length, 1);
    assertEquals(call.url.href, "https://api.github.com/repos/dono/organizador");
    assertEquals([call.headers.get("authorization"), call.headers.get("user-agent"), call.headers.get("accept"), call.headers.get("x-github-api-version")],
      [authorization, "Icarus", "application/vnd.github+json", "2022-11-28"]);
    assert(call.init.signal instanceof AbortSignal, "pedido ao GitHub com prazo");
    // O banco só com a chave de serviço; o token do GitHub nunca vai ao PostgREST.
    for (const r of requests.filter((r) => r.url.origin === "http://127.0.0.1:58521")) assertEquals([r.headers.get("apikey"), r.headers.get("authorization")], ["local-test-secret", "Bearer local-test-secret"]);
  }
});

Deno.test("shelf: data nula e repositório renomeado dentro do api.github.com gravam os números", async () => {
  const { post, saves } = deps({ claim: [item(1), item(2)], github: { "dono/repo-1": json(repo(0, null)), "dono/repo-2": at(json(repo(7)), "https://api.github.com/repositories/42") } });
  assertEquals(await (await post()).json(), { updated: 2 });
  assertEquals(saves, [{ p_results: [{ ...item(1), stars: 0, pushed_at: null }, { ...item(2), stars: 7, pushed_at: "2026-11-20T10:00:00Z" }] }]);
});

Deno.test("shelf: repositório que sumiu apaga os números", async () => {
  // orgs/dono é o link https://github.com/orgs/dono: tem o formato de repositório, mas a API responde 404.
  for (const status of [404, 451]) {
    const { post, saves } = deps({ claim: [item(1, "orgs/dono")], github: { "orgs/dono": json({ message: "Not Found" }, status) } });
    assertEquals(await (await post()).json(), { updated: 1 });
    assertEquals(saves, [{ p_results: [{ ...item(1, "orgs/dono"), stars: null, pushed_at: null }] }], String(status));
  }
});

Deno.test("shelf: limite do GitHub para a rodada e adia o resto", async () => {
  const limits: [string, () => Response][] = [
    // Corpo neutro nos dois primeiros: o cabeçalho é o único sinal de limite.
    ["403 com x-ratelimit-remaining 0", () => json({ message: "Forbidden" }, 403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1795000000" })],
    ["403 com retry-after", () => json({ message: "Forbidden" }, 403, { "x-ratelimit-remaining": "41", "retry-after": "60" })],
    // O GitHub documenta o limite secundário também sem os dois cabeçalhos, só com a mensagem.
    ["403 com a mensagem do limite secundário", () => json({ message: "You have exceeded a secondary rate limit. Please wait a few minutes before you try again." }, 403, { "x-ratelimit-remaining": "41" })],
    ["401", () => json({ message: "Bad credentials" }, 401)],
    ["429", () => json({ message: "API rate limit exceeded" }, 429)],
  ];
  for (const [label, reply] of limits) {
    const { post, saves, github } = deps({ claim: [item(1), item(2), item(3)], github: { "dono/repo-1": json(repo(5)), "dono/repo-2": reply, "dono/repo-3": json(repo(9)) } });
    assertEquals(await (await post()).json(), { updated: 1 }, label);
    assertEquals(saves, [{ p_results: [{ ...item(1), stars: 5, pushed_at: "2026-11-20T10:00:00Z" }, { ...item(2), retry: true }, { ...item(3), retry: true }] }], label);
    assertEquals(github().map((r) => r.url.pathname), ["/repos/dono/repo-1", "/repos/dono/repo-2"], label);
  }
});

Deno.test("shelf: 403 sem sinal de limite é repositório bloqueado, apaga os números dele e segue", async () => {
  const blocked = { message: "Repository access blocked", block: { reason: "tos", created_at: "2026-11-01T00:00:00Z" } };
  for (const headers of [{ "x-ratelimit-remaining": "58" }, {}] as Record<string, string>[]) {
    const { post, saves, github } = deps({ claim: [item(1), item(2)], github: { "dono/repo-1": json(blocked, 403, headers), "dono/repo-2": json(repo(8)) } });
    assertEquals(await (await post()).json(), { updated: 2 });
    assertEquals(saves, [{ p_results: [{ ...item(1), stars: null, pushed_at: null }, { ...item(2), stars: 8, pushed_at: "2026-11-20T10:00:00Z" }] }], JSON.stringify(headers));
    assertEquals(github().length, 2);
  }
});

Deno.test("shelf: 401 com GITHUB_TOKEN avisa no log, sem o valor do token; sem token, não avisa", async () => {
  const warned: unknown[][] = [], original = console.warn;
  console.warn = (...args: unknown[]) => { warned.push(args); };
  try {
    for (const env of [{ GITHUB_TOKEN: "ghp_segredo_de_teste" }, {}] as Record<string, string>[]) {
      const { post, saves } = deps({ env, claim: [item(1), item(2)], github: { "dono/repo-1": json({ message: "Bad credentials" }, 401) } });
      assertEquals(await (await post()).json(), { updated: 0 });
      assertEquals(saves, [{ p_results: [{ ...item(1), retry: true }, { ...item(2), retry: true }] }]);
    }
  } finally { console.warn = original; }
  assertEquals(warned.length, 1);
  assert(!JSON.stringify(warned).includes("ghp_segredo_de_teste"), "log sem o token");
  assert(JSON.stringify(warned).includes("GITHUB_TOKEN"), "o aviso cita o secret");
});

Deno.test("shelf: falha num item adia só ele", async () => {
  const failures: [string, Reply][] = [
    ["500", json({ message: "Server Error" }, 500)],
    ["rede recusada", () => { throw new TypeError("error sending request: Connection refused"); }],
    ["prazo vencido", () => { throw new DOMException("Signal timed out.", "TimeoutError"); }],
    ["JSON sem stargazers_count", json({ pushed_at: "2026-11-20T10:00:00Z" })],
    ["estrelas negativas", json(repo(-1))],
    ["data fora do formato", json(repo(3, "ontem"))],
    ["corpo que não é JSON", new Response("<html>", { status: 200 })],
    ["resposta final fora do api.github.com", at(json(repo(3)), "https://exemplo.com/repos/dono/repo-1")],
  ];
  for (const [label, reply] of failures) {
    const { post, saves, github } = deps({ claim: [item(1), item(2)], github: { "dono/repo-1": reply, "dono/repo-2": json(repo(8)) } });
    const res = await post();
    assertEquals([res.status, await res.json()], [200, { updated: 1 }], label);
    assertEquals(saves, [{ p_results: [{ ...item(1), retry: true }, { ...item(2), stars: 8, pushed_at: "2026-11-20T10:00:00Z" }] }], label);
    assertEquals(github().length, 2, label);
  }
});

Deno.test("shelf: repositório fora do formato não vai ao GitHub", async () => {
  const { post, saves, github } = deps({ claim: [item(1, "a/b/../c")] });
  assertEquals(await (await post()).json(), { updated: 0 });
  assertEquals(saves, [{ p_results: [{ ...item(1, "a/b/../c"), retry: true }] }]);
  assertEquals(github(), []);
});

Deno.test("shelf: limite do banco nas duas rodadas vira 429", async () => {
  const { post, requests } = deps({ refuse: "Muitas solicitações. Aguarde um minuto.", refusePreview: "Muitas solicitações. Aguarde um minuto." });
  const res = await post();
  assertEquals(res.status, 429);
  assertEquals((await res.json()).error.code, "RATE_LIMITED");
  assertEquals(requests.map((r) => r.url.pathname).sort(), ["/rest/v1/rpc/app_shelf_github_claim", "/rest/v1/rpc/app_shelf_preview_claim"]);
});

const limit = "Muitas solicitações. Aguarde um minuto.", dbFailure = () => json({ code: "XX000", message: "falha", details: null, hint: null }, 500);

Deno.test("shelf: as duas rodadas são independentes; a falha de uma não esconde o que a outra gravou", async () => {
  const one = { claim: [item(1)], github: { "dono/repo-1": () => json(repo(5)) } };
  const previews = { previews: { items: [site(1)], trash: [] }, sites: { "https://site-1.example.com/": html(og("https://cdn.example.com/og.png")), "https://cdn.example.com/og.png": image(png(1200, 630)) } };
  const cases: [string, Parameters<typeof deps>[0]][] = [
    ["limite do GitHub", { refuse: limit, ...previews }],
    ["falha no save do GitHub", { ...one, failGithubSave: dbFailure, ...previews }],
    ["limite da prévia", { ...one, refusePreview: limit }],
    ["falha no save da prévia", { ...one, ...previews, failSave: dbFailure }],
    // Migration da prévia não aplicada: o PostgREST não acha a função.
    ["prévia sem a migration", { ...one, failPreviewClaim: () => json({ code: "PGRST202", message: "Could not find the function public.app_shelf_preview_claim", details: null, hint: null }, 404) }],
  ];
  for (const [label, options] of cases) {
    const warned = await warnings(async () => {
      const { post, saves, previewSaves } = deps(options);
      const res = await post();
      assertEquals([res.status, await res.json()], [200, { updated: 1 }], label);
      // A rodada que falhou no save chegou a tentar gravar; a outra gravou.
      assertEquals([saves.length, previewSaves.length], [label === "limite do GitHub" ? 0 : 1, label.startsWith("limite da prévia") || label === "prévia sem a migration" ? 0 : 1], label);
    });
    // O limite é esperado e fica fora do log; a outra falha aparece, com a rodada e o status, sem chave nem link.
    if (label.startsWith("limite")) assertEquals(warned, [], label);
    else {
      assertEquals(warned.length, 1, label);
      assert(warned[0].includes(label.includes("GitHub") ? "GitHub" : "prévia") && warned[0].includes("503"), warned[0]);
      for (const secret of ["local-test-secret", "local-public", "site-1", "PGRST202"]) assert(!warned[0].includes(secret), warned[0]);
    }
  }
});

Deno.test("shelf: as duas rodadas falhando, o limite do banco responde 429; sem limite, vale o erro do GitHub", async () => {
  const one = { claim: [item(1)], github: { "dono/repo-1": () => json(repo(5)) } };
  const limited = await deps({ ...one, failGithubSave: dbFailure, refusePreview: limit }).post();
  assertEquals([limited.status, (await limited.json()).error.code], [429, "RATE_LIMITED"]);
  const failed = await deps({ ...one, failGithubSave: () => json({ code: "P0001", message: "Resultado do GitHub inválido.", details: null, hint: null }, 400),
    previews: { items: [site(1)], trash: [] }, sites: { "https://site-1.example.com/": html("") }, failSave: dbFailure }).post();
  assertEquals([failed.status, (await failed.json()).error.code], [422, "REQUEST_REJECTED"]);
});

// Prévia do site: imagens mínimas com o cabeçalho de cada formato, que é o que a Edge lê.
function png(width: number, height: number) {
  const bytes = new Uint8Array(33), view = new DataView(bytes.buffer);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  view.setUint32(16, width); view.setUint32(20, height);
  return bytes;
}
// GIF com tabela de cores global e, em cada quadro, a extensão de controle, a tabela local e um sub-bloco de dados, que podem pegar
// os bytes 0x2C e 0x21 que só a leitura bloco a bloco separa do começo de um quadro. O quadro pode passar da tela lógica.
function gif(width: number, height: number, frame = { left: 0, top: 0, width, height }, frames = 1) {
  const bytes = new Uint8Array(20 + 29 * frames), view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("GIF89a"));
  view.setUint16(6, width, true); view.setUint16(8, height, true);
  bytes[10] = 0x80;
  bytes.set([0x2c, 0x21, 0x2c, 0x21, 0x2c, 0x21], 13);
  let i = 19;
  for (let n = 0; n < frames; n++, i += 29) {
    bytes.set([0x21, 0xf9, 4, 0, 0, 0, 0, 0, 0x2c], i);
    view.setUint16(i + 9, frame.left, true); view.setUint16(i + 11, frame.top, true); view.setUint16(i + 13, frame.width, true); view.setUint16(i + 15, frame.height, true);
    bytes.set([0x80, 0x2c, 0x21, 0x2c, 0x21, 0x2c, 0x21, 2, 2, 0x2c, 0x21, 0], i + 17);
  }
  bytes[i] = 0x3b;
  return bytes;
}
function jpeg(width: number, height: number) {
  const bytes = new Uint8Array(40), view = new DataView(bytes.buffer);
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xc0, 0, 17, 8]);
  view.setUint16(25, height); view.setUint16(27, width);
  return bytes;
}
function webp(width: number, height: number) {
  const bytes = new Uint8Array(32), view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8X"));
  view.setUint32(24, (width - 1) | ((height - 1) << 24), true); view.setUint16(28, (height - 1) >> 8, true);
  return bytes;
}
const sha = async (bytes: Uint8Array<ArrayBuffer>) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (n) => n.toString(16).padStart(2, "0")).join("");
const html = (head: string, headers: Record<string, string> = {}) => () => new Response(`<!doctype html><html><head>${head}</head><body></body></html>`, { headers: { "content-type": "text/html; charset=utf-8", ...headers } });
const image = (bytes: Uint8Array<ArrayBuffer>, type = "image/png", headers: Record<string, string> = {}) => () => new Response(bytes.slice(), { headers: { "content-type": type, ...headers } });
const moved = (location: string, status = 301) => () => new Response(null, { status, headers: { location } });
const og = (url: string) => `<meta property="og:image" content="${url}">`;
const site = (n: number, url = `https://site-${n}.example.com/`, path: string | null = null) => ({ id: `1000000${n}-0000-4000-8000-000000000000`, url, path });
const shelfPath = /^shelf\/[0-9a-f]{16}-[0-9a-f]{8}\.(png|jpg|webp|gif)$/;

Deno.test("prévia: copia a og:image do site para o bucket e grava o caminho", async () => {
  const bytes = png(1200, 630);
  const { post, requests, previewSaves, uploads, outside } = deps({ previews: { items: [site(1)], trash: [] }, sites: {
    "https://site-1.example.com/": html(og("https://cdn.example.com/og.png")), "https://cdn.example.com/og.png": image(bytes),
  } });
  // O prazo de cada pedido ao site, medido na criação do sinal.
  const timeouts: number[] = [], timeout = AbortSignal.timeout;
  AbortSignal.timeout = (ms: number) => { timeouts.push(ms); return timeout.call(AbortSignal, ms); };
  let res: Response;
  try { res = await post(); } finally { AbortSignal.timeout = timeout; }
  assertEquals(timeouts, [5_000, 5_000]);
  assertEquals([res.status, await res.json()], [200, { updated: 1 }]);
  assertEquals(requests.filter((r) => r.url.origin === "http://127.0.0.1:58521").map((r) => r.url.pathname).filter((p) => p.startsWith("/rest/")),
    ["/rest/v1/rpc/app_shelf_github_claim", "/rest/v1/rpc/app_shelf_preview_claim", "/rest/v1/rpc/app_shelf_preview_save"]);
  const [sent] = uploads();
  const path = sent.url.pathname.replace("/storage/v1/object/icarus-brand/", "");
  assertMatch(path, shelfPath);
  assert(path.startsWith(`shelf/${(await sha(bytes)).slice(0, 16)}-`) && path.endsWith(".png"), path);
  assertEquals([sent.headers.get("content-type"), sent.headers.get("cache-control"), sent.headers.get("x-upsert")], ["image/png", "max-age=31536000", "false"]);
  assertEquals(new Uint8Array(sent.init.body as Uint8Array), bytes);
  assertEquals(previewSaves, [{ p_results: [{ ...site(1), path }], p_removed: [] }]);
  // Os pedidos ao site: prazo, redirecionamento manual e nada das chaves do Supabase.
  assertEquals(outside().map((r) => r.url.href), ["https://site-1.example.com/", "https://cdn.example.com/og.png"]);
  for (const r of outside()) {
    assertEquals(r.init.redirect, "manual");
    assert(r.init.signal instanceof AbortSignal, "pedido ao site com prazo");
    assertEquals([r.headers.get("authorization"), r.headers.get("apikey"), r.headers.get("user-agent")], [null, null, "Icarus"]);
  }
});

Deno.test("prévia: og:image por property ou name, aspas simples, duplas ou sem aspas, entidades e caminho relativo", () => {
  const page = "https://site.example.com/blog/post";
  const cases: [string, string | null][] = [
    ['<meta property=og:image content=https://cdn.example.com/sem-aspas.png>', "https://cdn.example.com/sem-aspas.png"],
    ["<meta name=twitter:image content=/img/t.png />", "https://site.example.com/img/t.png"],
    ['<meta property="og:image" content="https://cdn.example.com/a.png">', "https://cdn.example.com/a.png"],
    ["<meta name='og:image' content='/img/a.png'>", "https://site.example.com/img/a.png"],
    ['<META content="a.png" PROPERTY="OG:IMAGE" />', "https://site.example.com/blog/a.png"],
    ['<meta property="og:image" content="https://cdn.example.com/a.png?w=1&amp;h=2&#38;x=&#x33;">', "https://cdn.example.com/a.png?w=1&h=2&x=3"],
    ['<meta property="og:image:secure_url" content="https://cdn.example.com/b.png"><meta name="twitter:image" content="https://cdn.example.com/c.png">', "https://cdn.example.com/b.png"],
    ['<meta name="twitter:image" content="https://cdn.example.com/c.png">', "https://cdn.example.com/c.png"],
    ['<meta property="twitter:image" content="https://cdn.example.com/c.png"><meta property="og:image" content="https://cdn.example.com/a.png">', "https://cdn.example.com/a.png"],
    ['<meta property="og:image" content="  "><meta name="twitter:image" content="https://cdn.example.com/c.png">', "https://cdn.example.com/c.png"],
    ['<meta property="og:image" content="https://cdn.example.com/a.png"><meta property="og:image" content="https://cdn.example.com/z.png">', "https://cdn.example.com/a.png"],
    ['<meta data-property="og:image" content="https://cdn.example.com/x.png"><meta property="og:title" content="Título">', null],
    ['<meta property="og:image">', null],
    ["", null],
  ];
  for (const [head, expected] of cases) {
    const [found] = imageCandidates(`<html><head>${head}</head></html>`);
    assertEquals(found ? new URL(found, page).href : null, expected, head);
  }
  // Todas as candidatas, na ordem de preferência, para a Edge tentar a seguinte quando uma é recusada.
  assertEquals(imageCandidates('<meta name="twitter:image" content="https://c/t.png"><meta property="og:image" content="http://c/a.png">'
    + '<meta property="og:image:secure_url" content="https://c/s.png"><meta property="og:image" content="https://c/b.png">'),
    ["http://c/a.png", "https://c/b.png", "https://c/s.png", "https://c/t.png"]);
  // Custo em linha com o tamanho: tags sem fim e atributos sem aspas fechadas não travam a Edge.
  const started = performance.now();
  assertEquals(imageCandidates('<meta "'.repeat(70_000) + '<meta content="'.repeat(30_000) + ">"), []);
  assertEquals(imageCandidates(('<meta property="og:image" content="' + "a ".repeat(2_000) + ">").repeat(100) + "<meta name=" + "a".repeat(400_000) + ">"), []);
  assertEquals(imageCandidates(("<meta content=" + "a".repeat(4_000) + ">").repeat(120)), []);
  assert(performance.now() - started < 2_000, `imageCandidates levou ${performance.now() - started} ms`);
});

Deno.test("prévia: og:image recusada dá lugar à seguinte, na ordem", async () => {
  const { post, outside, previewSaves } = deps({ previews: { items: [site(1)], trash: [] }, sites: {
    "https://site-1.example.com/": html('<meta property="og:image" content="http://cdn.example.com/a.png"><meta property="og:image:secure_url" content="https://10.0.0.1/s.png">'
      + '<meta name="twitter:image" content="https://cdn.example.com/t.png">'),
    "https://cdn.example.com/t.png": image(png(1200, 630)),
  } });
  assertEquals(await (await post()).json(), { updated: 1 });
  assertEquals(outside().map((r) => r.url.href), ["https://site-1.example.com/", "https://cdn.example.com/t.png"]);
  assertMatch(String(previewSaves[0].p_results[0].path), shelfPath);
});

Deno.test("prévia: o endereço relativo vale a partir da página final, depois dos redirecionamentos", async () => {
  const { post, previewSaves, outside } = deps({ previews: { items: [site(1)], trash: [] }, sites: {
    "https://site-1.example.com/": moved("https://www.site-1.example.com/inicio/"),
    "https://www.site-1.example.com/inicio/": moved("/home/", 302),
    "https://www.site-1.example.com/home/": moved("pt/", 307),
    "https://www.site-1.example.com/home/pt/": html(og("og.png")),
    "https://www.site-1.example.com/home/pt/og.png": moved("https://cdn.example.com/og.png", 308),
    "https://cdn.example.com/og.png": image(png(1200, 630)),
  } });
  assertEquals(await (await post()).json(), { updated: 1 });
  assertMatch(String(previewSaves[0].p_results[0].path), shelfPath);
  assertEquals(outside().length, 6);
});

Deno.test("prévia: recusa endereço da rede interna sem pedir nada a ele", async () => {
  for (const blocked of ["http://cdn.example.com/x.png", "https://127.0.0.1/x.png", "https://127.1/x.png", "https://0x7f.0.0.1/x.png", "https://10.0.0.1/x.png",
    "https://[::1]/x.png", "https://[::ffff:127.0.0.1]/x.png", "https://localhost/x.png", "https://localhost./x.png", "https://app.localhost/x.png", "https://intranet/x.png",
    "https://impressora.local/x.png", "https://metadata.google.internal/x.png", "https://cdn.example.com:8443/x.png", "https://user:senha@cdn.example.com/x.png",
    "https://user@cdn.example.com/x.png", "data:image/png;base64,iVBORw0KGgo=", "javascript:alert(1)", "ftp://cdn.example.com/x.png", "//"]) {
    assertEquals(allowedUrl(blocked), null, blocked);
  }
  for (const allowed of ["https://cdn.example.com/x.png", "https://cdn.example.com:443/x.png", "https://cdn.example.com./x.png", "https://xn--fiq228c.example.com/x.png"])
    assertEquals(allowedUrl(allowed)?.protocol, "https:", allowed);
  // O link do item, a og:image e cada redirecionamento passam pela mesma conferência.
  const { post, previewSaves, outside } = deps({ previews: { items: [site(1, "https://127.0.0.1/"), site(2, "https://intranet.local/"), site(3), site(4), site(5)], trash: [] }, sites: {
    "https://site-3.example.com/": html(og("https://10.0.0.1/og.png")),
    "https://site-4.example.com/": moved("https://localhost/"),
    "https://site-5.example.com/": html(og("https://cdn.example.com/og.png")),
    "https://cdn.example.com/og.png": moved("https://169.254.169.254/latest/meta-data/"),
  } });
  assertEquals(await (await post()).json(), { updated: 0 });
  assertEquals(previewSaves[0].p_results, [site(1, "https://127.0.0.1/"), site(2, "https://intranet.local/"), site(3), site(4), site(5)].map(({ id, url }) => ({ id, url, path: null })));
  assertEquals(outside().map((r) => r.url.href).sort(), ["https://cdn.example.com/og.png", "https://site-3.example.com/", "https://site-4.example.com/", "https://site-5.example.com/"]);
});

Deno.test("prévia: no máximo 3 redirecionamentos", async () => {
  const { post, previewSaves, outside } = deps({ previews: { items: [site(1)], trash: [] }, sites: {
    "https://site-1.example.com/": moved("https://a.example.com/"), "https://a.example.com/": moved("https://b.example.com/"),
    "https://b.example.com/": moved("https://c.example.com/"), "https://c.example.com/": moved("https://d.example.com/"),
  } });
  assertEquals(await (await post()).json(), { updated: 0 });
  assertEquals(previewSaves[0].p_results, [{ ...site(1), path: null }]);
  assertEquals(outside().map((r) => r.url.hostname), ["site-1.example.com", "a.example.com", "b.example.com", "c.example.com"]);
});

Deno.test("prévia: PNG, JPEG, WebP e GIF pela assinatura, até 1 MB e 4096 px de cada lado", async () => {
  const accepted: [string, Uint8Array<ArrayBuffer>, string][] = [["jpg", jpeg(1200, 630), "image/jpeg"], ["webp", webp(1200, 630), "image/webp"],
    ["gif", gif(600, 300), "application/octet-stream"], ["png", png(4096, 4096), ""]];
  for (const [ext, bytes, type] of accepted) {
    const { post, previewSaves, uploads } = deps({ previews: { items: [site(1)], trash: [] }, sites: {
      "https://site-1.example.com/": html(og("https://cdn.example.com/og")), "https://cdn.example.com/og": image(bytes, type),
    } });
    assertEquals(await (await post()).json(), { updated: 1 }, ext);
    assert(String(previewSaves[0].p_results[0].path).endsWith(`.${ext}`), ext);
    assertEquals(uploads()[0].headers.get("content-type"), { jpg: "image/jpeg", webp: "image/webp", gif: "image/gif", png: "image/png" }[ext], ext);
  }
  let pulled = 0;
  const endless = () => new Response(new ReadableStream({ pull(controller) { pulled += 65_536; controller.enqueue(new Uint8Array(65_536)); } }), { headers: { "content-type": "image/png" } });
  const big = new Uint8Array(1_048_577); big.set(png(1200, 630));
  const refused: [string, () => Response][] = [
    ["texto com content-type de imagem", image(new TextEncoder().encode("<html>não é imagem</html>".padEnd(64, " ")))],
    ["SVG", image(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"></svg>'), "image/svg+xml")],
    ["largura acima de 4096", image(png(4097, 100))],
    ["altura acima de 4096", image(gif(100, 4097))],
    ["primeiro quadro do GIF mais largo que a tela", image(gif(100, 100, { left: 0, top: 0, width: 5000, height: 10 }))],
    ["primeiro quadro do GIF deslocado para fora", image(gif(1200, 630, { left: 0, top: 4000, width: 1200, height: 200 }))],
    ["GIF sem quadro", image(Object.assign(gif(600, 300), { 27: 0x3b }))],
    ["GIF animado, com dois quadros", image(gif(600, 300, undefined, 2), "image/gif")],
    ["sem dimensões", image(png(0, 630))],
    ["content-length acima de 1 MB", image(png(1200, 630), "image/png", { "content-length": "1048577" })],
    ["arquivo acima de 1 MB", image(big)],
    ["corpo sem fim", endless],
    ["404", () => new Response("não", { status: 404 })],
  ];
  for (const [label, reply] of refused) {
    const { post, previewSaves, uploads } = deps({ previews: { items: [site(1)], trash: [] }, sites: {
      "https://site-1.example.com/": html(og("https://cdn.example.com/og.png")), "https://cdn.example.com/og.png": reply,
    } });
    assertEquals(await (await post()).json(), { updated: 0 }, label);
    assertEquals(previewSaves[0].p_results, [{ ...site(1), path: null }], label);
    assertEquals(uploads(), [], label);
  }
  assert(pulled <= 1_048_576 + 2 * 65_536, `leu ${pulled} bytes do corpo sem fim`);
});

Deno.test("prévia: página que não é HTML, sem imagem ou com a imagem depois de 512 KB fica sem imagem", async () => {
  let pulled = 0;
  const filler = new TextEncoder().encode("<p>texto</p>".repeat(5_000));
  const long = () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("<html><head>")); }, pull(controller) {
    pulled += filler.length;
    controller.enqueue(pulled > 600_000 ? new TextEncoder().encode(og("https://cdn.example.com/og.png")) : filler);
  } }), { headers: { "content-type": "text/html" } });
  const pages: [string, Reply][] = [
    ["JSON", () => json({ og: "https://cdn.example.com/og.png" })],
    ["text/plain", () => new Response(`<html><head>${og("https://cdn.example.com/og.png")}</head></html>`)],
    ["imagem no lugar da página", image(png(1200, 630))],
    ["sem og:image", html('<meta property="og:title" content="Site">')],
    ["og:image depois de 512 KB", long],
    ["404", () => new Response("não", { status: 404, headers: { "content-type": "text/html" } })],
    ["403", () => new Response("bloqueado", { status: 403, headers: { "content-type": "text/html" } })],
    ["300", () => new Response(null, { status: 300, headers: { location: "https://a.example.com/" } })],
  ];
  for (const [label, reply] of pages) {
    const { post, previewSaves, outside } = deps({ previews: { items: [site(1, "https://site-1.example.com/", "shelf/0123456789abcdef-01234567.png")], trash: [] }, sites: { "https://site-1.example.com/": reply } });
    assertEquals(await (await post()).json(), { updated: 1 }, label);
    assertEquals(previewSaves[0].p_results, [{ ...site(1), path: null }], label);
    assertEquals(outside().length, 1, label);
  }
  assert(pulled <= 512 * 1024 + 2 * filler.length, `leu ${pulled} bytes da página`);
});

Deno.test("prévia: falha passageira adia só aquele item, sem tirar a imagem guardada", async () => {
  const kept = "shelf/0123456789abcdef-01234567.png";
  const failures: [string, Reply, Reply?][] = [
    ["rede recusada", () => { throw new TypeError("error sending request: Connection refused"); }],
    ["prazo vencido", () => { throw new DOMException("Signal timed out.", "TimeoutError"); }],
    ["500", () => new Response("erro", { status: 500 })],
    ["503", () => new Response("erro", { status: 503, headers: { "content-type": "text/html" } })],
    ["429", () => new Response("limite", { status: 429 })],
    ["408", () => new Response("prazo", { status: 408 })],
    ["imagem com 502", html(og("https://cdn.example.com/og.png")), () => new Response("erro", { status: 502 })],
    ["imagem com prazo vencido no corpo", html(og("https://cdn.example.com/og.png")), () => new Response(new ReadableStream({ pull() { throw new DOMException("Signal timed out.", "TimeoutError"); } }))],
  ];
  // Falha do site (rede, prazo, status) não vai ao log; o resto do teste mede o que vai.
  const warned = await warnings(async () => {
    for (const [label, page, picture] of failures) {
      const { post, previewSaves } = deps({ previews: { items: [site(1, "https://site-1.example.com/", kept), site(2)], trash: [] }, sites: {
        "https://site-1.example.com/": page, ...picture ? { "https://cdn.example.com/og.png": picture } : {},
        "https://site-2.example.com/": html(og("https://cdn.example.com/2.png")), "https://cdn.example.com/2.png": image(png(1200, 630)),
      } });
      assertEquals(await (await post()).json(), { updated: 1 }, label);
      assertEquals(previewSaves[0].p_results[0], { id: site(1).id, url: site(1).url, retry: true }, label);
      assertMatch(String(previewSaves[0].p_results[1].path), shelfPath, label);
    }
  });
  assertEquals(warned, []);
});

/** Avisos de console.warn durante `run`, em texto. */
async function warnings(run: () => Promise<void>) {
  const warned: string[] = [], original = console.warn;
  console.warn = (...args: unknown[]) => { warned.push(args.map(String).join(" ")); };
  try { await run(); } finally { console.warn = original; }
  return warned;
}

Deno.test("prévia: bucket que recusa e exceção inesperada vão ao log da função, sem segredo, e tentam de novo", async () => {
  const sites = { "https://site-1.example.com/": html(og("https://cdn.example.com/og.png")), "https://cdn.example.com/og.png": image(png(1200, 630)) };
  const upload = await warnings(async () => {
    const { post, previewSaves } = deps({ previews: { items: [site(1)], trash: [] }, sites,
      storage: { upload: () => json({ statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" }, 400) } });
    assertEquals(await (await post()).json(), { updated: 0 });
    assertEquals(previewSaves[0].p_results, [{ id: site(1).id, url: site(1).url, retry: true }]);
  });
  assertEquals(upload.length, 1);
  assert(upload[0].includes("icarus-brand") && upload[0].includes("new row violates row-level security policy"), upload[0]);
  const trash = ["shelf/0123456789abcdef-01234567.png"];
  const removal = await warnings(async () => {
    const { post, previewSaves } = deps({ previews: { items: [], trash }, storage: { remove: () => json({ statusCode: "500", error: "Internal", message: "bucket fora do ar" }, 500) } });
    assertEquals(await (await post()).json(), { updated: 0 });
    assertEquals(previewSaves, [{ p_results: [], p_removed: [] }]);
  });
  assertEquals(removal.length, 1);
  assert(removal[0].includes("lixeira") && removal[0].includes("bucket fora do ar"), removal[0]);
  const bug = await warnings(async () => {
    const { post, previewSaves } = deps({ previews: { items: [site(1)], trash: [] }, sites: { "https://site-1.example.com/": () => { throw new RangeError("defeito inesperado"); } } });
    assertEquals(await (await post()).json(), { updated: 0 });
    assertEquals(previewSaves[0].p_results, [{ id: site(1).id, url: site(1).url, retry: true }]);
  });
  assertEquals(bug.length, 1);
  assert(bug[0].includes("https://site-1.example.com/") && bug[0].includes("defeito inesperado"), bug[0]);
  for (const text of [...upload, ...removal, ...bug]) assert(!text.includes("local-test-secret") && !text.includes("local-public"), text);
});

Deno.test("prévia: a mesma imagem fica com o caminho de hoje, sem novo envio", async () => {
  const bytes = png(1200, 630), current = `shelf/${(await sha(bytes)).slice(0, 16)}-89abcdef.png`;
  const { post, previewSaves, uploads } = deps({ previews: { items: [site(1, "https://site-1.example.com/", current)], trash: [] }, sites: {
    "https://site-1.example.com/": html(og("https://cdn.example.com/og.png")), "https://cdn.example.com/og.png": image(bytes),
  } });
  assertEquals(await (await post()).json(), { updated: 0 });
  assertEquals(previewSaves, [{ p_results: [{ ...site(1), path: current }], p_removed: [] }]);
  assertEquals(uploads(), []);
});

Deno.test("prévia: a lixeira sai do bucket e depois do banco; falha no bucket deixa para depois", async () => {
  const trash = ["shelf/0123456789abcdef-01234567.png", "shelf/fedcba9876543210-76543210.gif"];
  const done = deps({ previews: { items: [], trash } });
  assertEquals(await (await done.post()).json(), { updated: 0 });
  assertEquals(done.removals(), [trash]);
  assertEquals(done.previewSaves, [{ p_results: [], p_removed: trash }]);
  const failed = deps({ previews: { items: [], trash }, storage: { remove: () => json({ statusCode: "500", error: "Internal", message: "falha" }, 500) } });
  assertEquals((await warnings(async () => assertEquals(await (await failed.post()).json(), { updated: 0 }))).length, 1);
  assertEquals(failed.previewSaves, [{ p_results: [], p_removed: [] }]);
});

Deno.test("prévia: recusa definitiva do save tira a imagem enviada; falha ambígua a deixa para a varredura", async () => {
  const sites = { "https://site-1.example.com/": html(og("https://cdn.example.com/og.png")), "https://cdn.example.com/og.png": image(png(1200, 630)) };
  const warned = await warnings(async () => {
  const refused = deps({ previews: { items: [site(1)], trash: [] }, sites, failSave: () => json({ code: "P0001", message: "Resultado da prévia inválido.", details: null, hint: null }, 400) });
  // A rodada do GitHub, vazia, deu certo, então a resposta é 200 com o que ela gravou.
  assertEquals(await (await refused.post()).json(), { updated: 0 });
  assertEquals(refused.removals(), [[refused.uploads()[0].url.pathname.replace("/storage/v1/object/icarus-brand/", "")]]);
  // O banco pode ter gravado antes de a resposta se perder: apagar agora quebraria a imagem.
  for (const failSave of [() => json({ code: "XX000", message: "falha", details: null, hint: null }, 500), () => { throw new TypeError("error sending request: Connection reset"); }]) {
    const ambiguous = deps({ previews: { items: [site(1)], trash: [] }, sites, failSave });
    assertEquals(await (await ambiguous.post()).json(), { updated: 0 });
    assertEquals(ambiguous.uploads().length, 1);
    assertEquals(ambiguous.removals(), []);
  }
  });
  // A rodada da prévia falhou nas três, com o GitHub dando certo: um aviso em cada.
  assertEquals(warned.map((text) => text.includes("prévia") && /\b(422|503)\b/.test(text)), [true, true, true]);
});

Deno.test("prévia: falha ao tirar do bucket a imagem recusada pelo banco vai ao log, sem segredo", async () => {
  const sites = { "https://site-1.example.com/": html(og("https://cdn.example.com/og.png")), "https://cdn.example.com/og.png": image(png(1200, 630)) };
  const warned = await warnings(async () => {
    const refused = deps({ previews: { items: [site(1)], trash: [] }, sites,
      failSave: () => json({ code: "P0001", message: "Resultado da prévia inválido.", details: null, hint: null }, 400),
      storage: { remove: () => json({ statusCode: "500", error: "Internal", message: "bucket fora do ar" }, 500) } });
    assertEquals(await (await refused.post()).json(), { updated: 0 });
    assertEquals(refused.removals().length, 1);
  });
  // O aviso do bucket e o da rodada da prévia, que falhou com o GitHub dando certo.
  assertEquals(warned.length, 2);
  assert(warned.some((text) => text.includes("icarus-brand") && text.includes("bucket fora do ar")), warned.join("\n"));
  for (const text of warned) assert(!text.includes("local-test-secret") && !text.includes("local-public"), text);
});

Deno.test("prévia: GitHub e prévias somam na mesma rodada", async () => {
  const both = deps({ claim: [item(1)], github: { "dono/repo-1": json(repo(5)) }, previews: { items: [site(1)], trash: [] }, sites: {
    "https://site-1.example.com/": html(og("https://cdn.example.com/og.png")), "https://cdn.example.com/og.png": image(png(1200, 630)),
  } });
  assertEquals(await (await both.post()).json(), { updated: 2 });
});

Deno.test("prévia: GIF animado e imagem recusada dão lugar à candidata seguinte, cada endereço uma vez, até 3 por site", async () => {
  const { post, previewSaves, outside, uploads } = deps({ previews: { items: [site(1), site(2)], trash: [] }, sites: {
    // A mesma imagem em og:image e og:image:secure_url é pedida uma vez só.
    "https://site-1.example.com/": html(og("https://cdn.example.com/anim.gif") + '<meta property="og:image:secure_url" content="https://cdn.example.com/anim.gif">'
      + '<meta name="twitter:image" content="https://cdn.example.com/t.png">'),
    "https://cdn.example.com/anim.gif": image(gif(600, 300, undefined, 2), "image/gif"), "https://cdn.example.com/t.png": image(png(1200, 630)),
    "https://site-2.example.com/": html([1, 2, 3, 4].map((n) => og(`https://cdn.example.com/${n}.png`)).join("")),
    ...Object.fromEntries([1, 2, 3, 4].map((n) => [`https://cdn.example.com/${n}.png`, () => new Response("não", { status: 404 })])),
  } });
  assertEquals(await (await post()).json(), { updated: 1 });
  assertMatch(String(previewSaves[0].p_results[0].path), /\.png$/);
  assertEquals(previewSaves[0].p_results[1], { ...site(2), path: null });
  assertEquals(uploads().length, 1);
  assertEquals(outside().map((r) => r.url.href).sort(), ["https://cdn.example.com/1.png", "https://cdn.example.com/2.png", "https://cdn.example.com/3.png",
    "https://cdn.example.com/anim.gif", "https://cdn.example.com/t.png", "https://site-1.example.com/", "https://site-2.example.com/"]);
});

Deno.test("prévia: nome público que resolve para a rede interna é recusado sem pedido", async () => {
  const internal = ["127.0.0.1", "0.0.0.0", "10.1.2.3", "100.64.0.1", "100.127.255.254", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.0.0.8",
    "192.0.2.1", "192.168.1.1", "198.18.0.1", "198.19.255.1", "198.51.100.1", "203.0.113.1", "224.0.0.1", "239.255.255.250", "240.0.0.1", "255.255.255.255",
    "::", "::1", "::ffff:127.0.0.1", "::ffff:a9fe:a9fe", "::7f00:1", "64:ff9b::a00:1", "fc00::1", "fd12:3456::1", "fe80::1", "febf::1", "ff02::1",
    "2001:db8::1", "fe80::1%en0", "não é IP", "1.300.0.1",
    // 6to4 com o IPv4 de dentro interno (127.0.0.1, 10.0.0.1) e Teredo, que esconde o IPv4.
    "2002:7f00:1::", "2002:a00:1::1", "2001:0::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2"];
  const external = ["93.184.215.14", "100.63.255.255", "100.128.0.1", "172.15.255.255", "172.32.0.1", "192.0.1.1", "198.20.0.1", "223.255.255.255",
    "2606:4700:10::6814:179a", "::ffff:93.184.215.14", "64:ff9b::808:808", "2002:5db8:d70e::1"];
  const names: [string, string[]][] = [
    // Os dois nomes da vida real: o curinga do nip.io e o do localtest.me resolvem para o loopback.
    ["127.0.0.1.nip.io", ["127.0.0.1"]], ["app.localtest.me", ["127.0.0.1"]],
    ...internal.map((ip, n): [string, string[]] => [`interno-${n}.example.com`, [ip]]),
    // Um endereço interno entre públicos também recusa: o fetch pode usar qualquer um deles.
    ["misto.example.com", ["93.184.215.14", "2606:4700:10::6814:179a", "::1"]],
    ...external.map((ip, n): [string, string[]] => [`publico-${n}.example.com`, [ip]]),
  ];
  const opened = names.filter(([name]) => name.startsWith("publico-")).map(([name]) => `https://${name}/`);
  const { post, previewSaves, outside, lookups } = deps({ dns: Object.fromEntries(names),
    previews: { items: names.map(([name], n) => site(n, `https://${name}/`)), trash: [] }, sites: Object.fromEntries(opened.map((url) => [url, html("")])) });
  assertEquals(await (await post()).json(), { updated: 0 });
  assertEquals(previewSaves[0].p_results, names.map(([name], n) => ({ ...site(n, `https://${name}/`), path: null })));
  assertEquals(outside().map((r) => r.url.href).sort(), opened.sort());
  assert(lookups.includes("A 127.0.0.1.nip.io") && lookups.includes("AAAA 127.0.0.1.nip.io"), "A e AAAA");
});

Deno.test("prévia: redirecionamento e imagem com nome que resolve para a rede interna são recusados sem pedido", async () => {
  const { post, previewSaves, outside } = deps({ dns: { "interno.example.com": ["10.0.0.1"], "img-interna.example.com": ["93.184.215.14", "fd00::1"] },
    previews: { items: [site(1), site(2)], trash: [] }, sites: {
      "https://site-1.example.com/": moved("https://interno.example.com/"),
      "https://site-2.example.com/": html(og("https://img-interna.example.com/og.png") + '<meta name="twitter:image" content="https://cdn.example.com/t.png">'),
      "https://cdn.example.com/t.png": image(png(1200, 630)),
    } });
  assertEquals(await (await post()).json(), { updated: 1 });
  assertEquals(previewSaves[0].p_results[0], { ...site(1), path: null });
  assertMatch(String(previewSaves[0].p_results[1].path), shelfPath);
  assertEquals(outside().map((r) => r.url.href).sort(), ["https://cdn.example.com/t.png", "https://site-1.example.com/", "https://site-2.example.com/"]);
});

Deno.test("prévia: nome sem endereço ou DNS sem resposta adiam o item, sem pedido; o erro inesperado do DNS avisa uma vez por rodada, sem o nome", async () => {
  const resolver = (name: string, type: "A" | "AAAA") => name === "site-1.example.com" ? Promise.reject(new Deno.errors.NotFound("no records found"))
    // Só o A respondeu: sem o AAAA conferido, o pedido não sai.
    : name === "site-2.example.com" && type === "AAAA" ? Promise.reject(new Deno.errors.TimedOut("DNS sem resposta para site-2.example.com"))
    : name === "site-4.example.com" ? Promise.reject(new Deno.errors.ConnectionRefused("10.0.0.2:53 recusou"))
    : Promise.resolve(type === "A" ? ["93.184.215.14"] : []);
  const warned = await warnings(async () => {
    const { post, previewSaves, outside } = deps({ resolver, previews: { items: [site(1), site(2), site(3), site(4)], trash: [] }, sites: {
      "https://site-3.example.com/": html(og("https://cdn.example.com/og.png")), "https://cdn.example.com/og.png": image(png(1200, 630)),
    } });
    assertEquals(await (await post()).json(), { updated: 1 });
    assertEquals([0, 1, 3].map((i) => previewSaves[0].p_results[i]), [site(1), site(2), site(4)].map(({ id, url }) => ({ id, url, retry: true })));
    assertMatch(String(previewSaves[0].p_results[2].path), shelfPath);
    assertEquals(outside().map((r) => r.url.href), ["https://site-3.example.com/", "https://cdn.example.com/og.png"]);
  });
  // O NotFound de site-1 é nome sem endereço e fica fora; dos dois erros inesperados, só o primeiro vai ao log.
  assertEquals(warned.length, 1);
  assertMatch(warned[0], /Deno\.resolveDns.*(TimedOut|ConnectionRefused)/);
  for (const secret of ["site-", "10.0.0.2"]) assert(!warned[0].includes(secret), warned[0]);
});

Deno.test("prévia: sem resolvedor de DNS na Edge, nada sai para os sites, os itens tentam de novo e o log avisa uma vez", async () => {
  const kept = "shelf/0123456789abcdef-01234567.png";
  const unavailable: [string, Dependencies["resolveDns"] | null][] = [
    ["ausente", null],
    ["sem permissão", () => Promise.reject(new Deno.errors.NotCapable('Requires net access to "10.0.0.2:53", run again with the --allow-net flag'))],
    ["negado", () => Promise.reject(new Deno.errors.PermissionDenied('Requires net access to "10.0.0.2:53"'))],
    ["sem suporte", () => Promise.reject(new Deno.errors.NotSupported("resolveDns"))],
  ];
  for (const [label, resolver] of unavailable) {
    const warned = await warnings(async () => {
      const { post, previewSaves, outside } = deps({ resolver, previews: { items: [site(1, "https://site-1.example.com/", kept), site(2)], trash: [] } });
      assertEquals(await (await post()).json(), { updated: 0 }, label);
      assertEquals(previewSaves[0].p_results, [site(1), site(2)].map(({ id, url }) => ({ id, url, retry: true })), label);
      assertEquals(outside(), [], label);
    });
    assertEquals(warned.length, 1, label);
    assert(warned[0].includes("DNS"), warned[0]);
    for (const secret of ["10.0.0.2", "site-1", "site-2", "local-test-secret"]) assert(!warned[0].includes(secret), warned[0]);
  }
});
