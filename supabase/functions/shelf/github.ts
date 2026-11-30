import type { Dependencies } from "../_shared/client.ts";

/** Números do repositório; "gone" apaga os números, "limited" para a rodada e "retry" tenta de novo em 1 h. */
export type GithubResult = { stars: number; pushed_at: string | null } | "gone" | "limited" | "retry";

// O formato da coluna github_repo: sem `..` nem barra a mais, o caminho do pedido não sai de /repos/<dono>/<repo>.
const repoFormat = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/;
// A mesma data que app_shelf_github_save aceita; fora dela, o banco recusaria a rodada inteira.
const isoDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/** Estrelas e data do último push pela API pública do GitHub, com o token opcional e 5 segundos de prazo. */
export async function fetchRepo(d: Dependencies, repo: string): Promise<GithubResult> {
  if (!repoFormat.test(repo)) return "retry";
  const token = d.env("GITHUB_TOKEN");
  let response: Response;
  try {
    response = await d.fetch(`https://api.github.com/repos/${repo}`, {
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Icarus", ...token ? { Authorization: `Bearer ${token}` } : {} },
      signal: AbortSignal.timeout(5_000),
    });
  } catch { return "retry"; }
  // O GitHub redireciona repositório renomeado dentro da própria API; resposta final de outro endereço não vale.
  const status = response.url.startsWith("https://api.github.com/") ? response.status : 0;
  if (status !== 200) {
    const message = status === 403 ? await response.text().catch(() => "") : "";
    if (status !== 403) await response.body?.cancel().catch(() => {});
    // Token inválido ou revogado pararia toda rodada sem rastro; o aviso vai ao log da função, sem o valor do token.
    if (status === 401 && token) console.warn("O GitHub recusou o GITHUB_TOKEN da Edge shelf (401). Troque ou remova o secret.");
    // O 403 é limite com x-ratelimit-remaining 0, retry-after ou a mensagem do limite secundário; sem eles, é repositório
    // bloqueado, definitivo como o 451, e não pode voltar sempre primeiro no claim e travar a rodada.
    const limit403 = status === 403 && (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after") || /rate limit/i.test(message));
    return status === 401 || status === 429 || limit403 ? "limited" : status === 403 || status === 404 || status === 451 ? "gone" : "retry";
  }
  const data = await response.json().catch(() => null);
  const stars = data?.stargazers_count, pushed = data?.pushed_at;
  // Estrelas cabem no integer da coluna.
  if (!Number.isInteger(stars) || stars < 0 || stars > 2_147_483_647) return "retry";
  if (pushed !== null && (typeof pushed !== "string" || !isoDate.test(pushed) || Number.isNaN(Date.parse(pushed)))) return "retry";
  return { stars, pushed_at: pushed };
}
