import { beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  sessionStorage.clear();
  vi.resetModules();
});

async function demo(email = "admin@demo.icarus.test", password = "DemoAdmin123") {
  const { transport, url } = await import("../demo/transport");
  const { access_token } = await (await transport(url + "/auth/v1/token", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }),
  })).json();
  return async <T>(name: string, args: Record<string, unknown> = {}) => (await transport(url + "/rest/v1/rpc/" + name, {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${access_token}` }, body: JSON.stringify(args),
  })).json() as Promise<T>;
}

it("a demonstração mostra no ranking os mesmos pontos do servidor", async () => {
  const call = await demo();
  expect((await call<{ rules: Record<string, number> }>("app_ranking", { p_period: "current", p_page: 1 })).rules)
    .toEqual({ post: 5, reply: 3, like: 1, lesson: 8, certificate: 15, rating_lesson: 2, rating_event: 3, rating_course: 10 });
});

it("o painel de avaliações da demonstração tira as avaliações de aluno suspenso, como o servidor", async () => {
  const lesson = "00000000-0000-4000-8000-000000000300";
  const member = await demo("aluno@demo.icarus.test", "DemoAluno123");
  expect(await member("app_rate", { p_target: "lesson", p_id: lesson, p_stars: 4, p_comment: "Comentário fictício." })).toMatchObject({ first: true });
  type Panel = { total: number; items: { member_name: string }[] };
  vi.resetModules();
  const admin = await demo();
  const before = await admin<Panel>("app_admin_ratings", {});
  expect(before.items.map(({ member_name }) => member_name)).toContain("Marina Costa");
  // A demonstração não suspende pela tela; a suspensão entra direto no estado salvo da sessão.
  const key = "icarus-static-demo-data-v4";
  const saved = JSON.parse(sessionStorage.getItem(key)!);
  saved.profiles.find((profile: { full_name: string }) => profile.full_name === "Marina Costa").suspended = true;
  sessionStorage.setItem(key, JSON.stringify(saved));
  vi.resetModules();
  const after = await (await demo())<Panel>("app_admin_ratings", {});
  expect(after.total).toBe(before.total - 1);
  expect(after.items.map(({ member_name }) => member_name)).not.toContain("Marina Costa");
});
