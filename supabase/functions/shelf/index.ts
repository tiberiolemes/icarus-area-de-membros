import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { clients, defaults, rpc, throttle, type Dependencies } from "../_shared/client.ts";
import { endpoint, HttpError } from "../_shared/http.ts";
import { fetchRepo } from "./github.ts";
import { refreshPreviews } from "./preview.ts";

/** Uma rodada: o banco reserva até 10 itens vencidos (com o limite de 30 rodadas por minuto), um pedido ao GitHub por
 * item, em ordem, e uma gravação só no fim. O limite do GitHub para a rodada e deixa o resto para 1 h depois. */
async function refreshGithub(d: Dependencies, admin: SupabaseClient): Promise<number> {
  const claimed: { id: string; repo: string }[] = await throttle(admin, "app_shelf_github_claim");
  if (!claimed.length) return 0;
  const results: Record<string, unknown>[] = [];
  let limited = false;
  for (const { id, repo } of claimed) {
    const result = limited ? "retry" : await fetchRepo(d, repo);
    if (result === "limited") limited = true;
    results.push(result === "limited" || result === "retry" ? { id, repo, retry: true }
      : result === "gone" ? { id, repo, stars: null, pushed_at: null } : { id, repo, ...result });
  }
  return await rpc(admin, "app_shelf_github_save", { p_results: results });
}

const limited = (error: unknown) => error instanceof HttpError && error.status === 429;

/** Os números do GitHub e a prévia dos sites fora dele, ao mesmo tempo e independentes: o limite ou a falha de uma rodada não
 * impede a outra nem esconde o que ela gravou. `updated` soma as rodadas que deram certo; com as duas falhando, o limite do banco
 * responde 429 e, sem ele, vale o erro do GitHub. Uma rodada que falha sem ser pelo limite, com a outra respondendo 200, vai ao log
 * (a prévia sem a migration, por exemplo), só com o nome da rodada e o status. */
export async function refreshShelf(d: Dependencies, admin: SupabaseClient): Promise<{ updated: number }> {
  const rounds = await Promise.allSettled([refreshGithub(d, admin), refreshPreviews(d, admin)]);
  const done = rounds.flatMap((round) => round.status === "fulfilled" ? [round.value] : []);
  const errors = rounds.flatMap((round) => round.status === "rejected" ? [round.reason] : []);
  if (!done.length) throw errors.find(limited) ?? errors[0];
  rounds.forEach((round, i) => {
    if (round.status === "fulfilled" || limited(round.reason)) return;
    const error = round.reason, detail = error instanceof HttpError ? `${error.status} ${error.code}` : error instanceof Error ? error.name : typeof error;
    console.warn(`A Edge shelf respondeu 200, mas a rodada ${i ? "da prévia dos sites" : "do GitHub"} falhou (${detail}).`);
  });
  return { updated: done.reduce((sum, value) => sum + value, 0) };
}

// POST sem sessão, do membro ou do visitante: o corpo é ignorado e só o banco escolhe o que consultar.
export const createHandler = (d: Dependencies = defaults) => endpoint(() => refreshShelf(d, clients(d).admin), d.env);
if (import.meta.main) Deno.serve(createHandler());
