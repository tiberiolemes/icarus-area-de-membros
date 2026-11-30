import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { clients, defaults, rpc, throttle, type Dependencies } from "../_shared/client.ts";
import { endpoint } from "../_shared/http.ts";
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

/** Os números do GitHub e depois a prévia dos sites fora dele; `updated` soma os itens que mudaram nos dois. */
export async function refreshShelf(d: Dependencies, admin: SupabaseClient): Promise<{ updated: number }> {
  const github = await refreshGithub(d, admin);
  return { updated: github + await refreshPreviews(d, admin) };
}

// POST sem sessão, do membro ou do visitante: o corpo é ignorado e só o banco escolhe o que consultar.
export const createHandler = (d: Dependencies = defaults) => endpoint(() => refreshShelf(d, clients(d).admin), d.env);
if (import.meta.main) Deno.serve(createHandler());
