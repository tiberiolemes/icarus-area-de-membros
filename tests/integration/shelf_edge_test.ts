import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import type { Dependencies } from "../../supabase/functions/_shared/client.ts";
import { createHandler } from "../../supabase/functions/shelf/index.ts";

const json = (value: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", ...headers } });
// O fetch de verdade preenche `url` com o endereço final, depois dos redirecionamentos; a resposta falsa precisa dele.
const at = (response: Response, url: string) => Object.defineProperty(response, "url", { value: url });
const repo = (stars: number, pushed_at: string | null = "2026-11-20T10:00:00Z") => ({ stargazers_count: stars, pushed_at, full_name: "x/y" });
const item = (n: number, name = `dono/repo-${n}`) => ({ id: `0000000${n}-0000-4000-8000-000000000000`, repo: name });
type Reply = Response | (() => Response | Promise<Response>);

function deps({ claim = [], github = {}, env = {}, refuse }: { claim?: { id: string; repo: string }[]; github?: Record<string, Reply>; env?: Record<string, string>; refuse?: string } = {}) {
  const requests: { url: URL; headers: Headers; init: RequestInit }[] = [];
  const saves: unknown[] = [];
  const values: Record<string, string> = { SUPABASE_URL: "http://127.0.0.1:58521", SUPABASE_ANON_KEY: "local-public", SUPABASE_SERVICE_ROLE_KEY: "local-test-secret", APP_ORIGIN: "http://127.0.0.1:8088", ICARUS_MODE: "local", ...env };
  const fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push({ url, headers: new Headers(init.headers), init });
    if (url.href === "http://127.0.0.1:58521/rest/v1/rpc/app_shelf_github_claim")
      return refuse ? json({ code: "P0001", message: refuse, details: null, hint: null }, 400) : json(claim);
    if (url.href === "http://127.0.0.1:58521/rest/v1/rpc/app_shelf_github_save") {
      const body = JSON.parse(String(init.body)) as { p_results: Record<string, unknown>[] };
      saves.push(body);
      return json(body.p_results.filter((r) => !r.retry).length);
    }
    const reply = url.origin === "https://api.github.com" && github[url.pathname.replace(/^\/repos\//, "")];
    if (reply) { const response = await (typeof reply === "function" ? reply() : reply); return response.url ? response : at(response, url.href); }
    throw Error(`Pedido inesperado: ${init.method ?? "GET"} ${url.href}`);
  }) as typeof globalThis.fetch;
  const d: Dependencies = { env: (name) => values[name], fetch, client: createClient };
  const post = (body?: string) => createHandler(d)(new Request("http://127.0.0.1:58521/functions/v1/shelf", { method: "POST", body }));
  return { post, requests, saves, github: () => requests.filter((r) => r.url.origin === "https://api.github.com") };
}

Deno.test("shelf: sem item vencido, não chama o GitHub", async () => {
  const { post, requests, saves, github } = deps();
  const res = await post("não é JSON");
  assertEquals([res.status, await res.json()], [200, { updated: 0 }]);
  assertEquals(github(), []);
  assertEquals(saves, []);
  assertEquals(requests.map((r) => r.url.pathname), ["/rest/v1/rpc/app_shelf_github_claim"]);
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

Deno.test("shelf: limite do banco vira 429", async () => {
  const { post, requests } = deps({ refuse: "Muitas solicitações. Aguarde um minuto." });
  const res = await post();
  assertEquals(res.status, 429);
  assertEquals((await res.json()).error.code, "RATE_LIMITED");
  assertEquals(requests.map((r) => r.url.pathname), ["/rest/v1/rpc/app_shelf_github_claim"]);
});
