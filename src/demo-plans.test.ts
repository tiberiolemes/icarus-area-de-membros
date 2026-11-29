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
type Plans = { plans: { id: string; slug: string }[] };
const slugs = (data: Plans) => data.plans.map((plan) => plan.slug);

it("na demonstração, o curso por plano mostra ao aluno o plano que o libera, e a equipe não recebe planos", async () => {
  const member = await demo("aluno@demo.icarus.test", "DemoAluno123");
  const locked = await member<{ course: { can_access: boolean; unlock_plans: { slug: string; price_cents: number }[] } }>("app_course", { p_slug: "design-system" });
  expect(locked.course.can_access).toBe(false);
  expect(locked.course.unlock_plans).toEqual([expect.objectContaining({ slug: "design-system-demo", price_cents: 9900 })]);
  const open = await member<{ course: { unlock_plans: unknown[] } }>("app_course", { p_slug: "estrutura-cursos" });
  expect(open.course.unlock_plans).toEqual([]);
  vi.resetModules();
  const admin = await demo();
  expect((await admin<{ course: { unlock_plans: unknown[] } }>("app_course", { p_slug: "design-system" })).course.unlock_plans).toEqual([]);
});

it("na demonstração, o plano tirado da lista some da lista do aluno e continua no link e no curso", async () => {
  const admin = await demo();
  const plan = (await admin<Plans>("app_bootstrap")).plans.find((item) => item.slug === "design-system-demo")!;
  await admin("app_admin_save", { p_entity: "plans", p_id: plan.id, p_data: { listed: false } });
  // A equipe continua vendo o plano para marcá-lo nas regras de acesso.
  expect(slugs(await admin<Plans>("app_bootstrap"))).toContain("design-system-demo");
  vi.resetModules();
  const member = await demo("aluno@demo.icarus.test", "DemoAluno123");
  expect(slugs(await member<Plans>("app_bootstrap"))).not.toContain("design-system-demo");
  expect(slugs(await member<Plans>("app_public_context"))).not.toContain("design-system-demo");
  expect(slugs(await member<Plans>("app_public_context", { p_plan: "design-system-demo" }))).toContain("design-system-demo");
  expect((await member<{ course: { unlock_plans: { slug: string }[] } }>("app_course", { p_slug: "design-system" })).course.unlock_plans
    .map((item) => item.slug)).toEqual(["design-system-demo"]);
});
