// Sem React: a demonstração também importa estas regras.

/** Apara como o banco: os espaços \p{Zs} de app_admin_save_portal. Em Como começar (`multiline`), também tabulação e
 * quebras de linha nas pontas, com \r\n virando \n; as quebras do meio ficam. */
export const trimShelfText = (text: string, multiline = false) => multiline
  ? text.replaceAll("\r\n", "\n").replace(/^[\p{Zs}\t\n\r]+|[\p{Zs}\t\n\r]+$/gu, "")
  : text.replace(/^\p{Zs}+|\p{Zs}+$/gu, "");

/** Ordem alfabética das categorias, a mesma no filtro da página e no painel (o banco ordena pela colação dele). Gêmea em
 * supabase/functions/portal/html.ts, com as listas abaixo: mudar uma pede mudar a outra. */
export const byShelfName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name, "pt-BR");

// Listas, rótulos, estrelas, data e imagem, daqui até githubImage: gêmeas de supabase/functions/portal/html.ts (Edge portal).
// Mudar uma pede mudar a outra.
export const shelfKinds = [["app", "App"], ["skill", "Skill"], ["terminal", "Terminal"], ["library", "Biblioteca"], ["model", "Modelo"],
  ["components", "Componentes"], ["mcp", "MCP"], ["plugin", "Plugin"], ["data", "Dados"], ["tool", "Ferramenta"]] as const;
export const shelfLevels = [["easy", "Fácil"], ["medium", "Médio"], ["advanced", "Avançado"]] as const;
export const shelfCosts = [["free", "Grátis"], ["freemium", "Freemium"], ["paid", "Pago"]] as const;
export type ShelfKind = (typeof shelfKinds)[number][0];
export type ShelfLevel = (typeof shelfLevels)[number][0];
export type ShelfCost = (typeof shelfCosts)[number][0];
/** Rótulo de um valor das listas acima; valor fora da lista fica sem rótulo. */
export const optionLabel = (list: readonly (readonly [string, string])[], value: string) => list.find(([key]) => key === value)?.[1] ?? "";

const stars = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
// O ICU separa número e unidade com espaço sem quebra; o texto fixo usa o espaço comum, o mesmo em qualquer versão do ICU.
export const starsText = (count: number) => count === 1 ? "1 estrela" : `${stars.format(count).replace(/\s/g, " ")} estrelas`;
const pushed = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" });
export const pushedText = (iso: string) => `Última atualização em ${pushed.format(new Date(iso))}`;
/** A prévia que o GitHub gera para o repositório (`dono/repo`, no formato da coluna github_repo). */
export const githubImage = (repo: string) => `https://opengraph.githubassets.com/1/${repo}`;

/** Texto fixo para o membro colar na IA dele antes de instalar o item. */
export const verificationPrompt = ({ name, url }: { name: string; url: string }) => `Quero instalar ou usar ${name} (${url}). Antes, verifique para mim:
1. O que faz e se resolve o que eu preciso.
2. Se o projeto está ativo: última atualização, issues abertas e se o repositório foi arquivado.
3. Que acessos pede (arquivos, terminal, contas, chaves de API) e se algum deles é arriscado.
4. Quanto custa, inclusive serviços pagos que usa por trás.
5. Como instalar com segurança, passo a passo.
Se não conseguir abrir o link, me avise antes de responder.`;

/** Item de app_private.shelf_json(): `github` só em repositório do GitHub, com os números nulos até a primeira consulta;
 * `preview_path`, desde a 2.19.0, a prévia do site no bucket icarus-brand, só fora do GitHub e nula até a primeira consulta. */
export type ShelfItem = {
  id: string; name: string; url: string; kind: ShelfKind; category_id: string | null; description: string; uses: string[];
  alternative_to: string; getting_started: string; level: ShelfLevel; requirements: string[]; cost: ShelfCost; tested: boolean; featured: boolean;
  github: { repo: string; stars: number | null; pushed_at: string | null } | null; preview_path: string | null;
};
/** DTO de app_shelf e app_portal_shelf: só publicados, e só as categorias com item publicado. */
export type Shelf = { name: string; intro: string; github_due: boolean; categories: { id: string; name: string }[]; items: ShelfItem[] };
export type AdminShelfData = {
  name: string; intro: string; categories: { id: string; name: string; item_count: number }[];
  items: (ShelfItem & { status: "draft" | "published" })[];
};

export type ShelfFilters = { q: string; category: string; kind: string; level: string; free: boolean; tested: boolean };
const listed = (list: readonly (readonly [string, string])[], value: string | null) => list.some(([key]) => key === value) ? value! : "";
/** Filtros do endereço: busca até 200 pontos de código, categoria pelo nome, tipo e nível só da lista. */
export function readShelfFilters(params: URLSearchParams): ShelfFilters {
  return {
    q: [...(params.get("q") ?? "")].slice(0, 200).join(""),
    category: params.get("categoria") ?? "",
    kind: listed(shelfKinds, params.get("tipo")),
    level: listed(shelfLevels, params.get("nivel")),
    free: params.get("gratis") === "1",
    tested: params.get("testados") === "1",
  };
}

// Como a busca do painel: sem acento nem maiúscula.
const searchable = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
/** Itens que passam na busca (o trecho inteiro) e nos filtros, separados em destaque e demais, na ordem do DTO. */
export function filterShelf(shelf: Shelf, filters: ShelfFilters) {
  const names = new Map(shelf.categories.map(({ id, name }) => [id, name]));
  // Categoria que não existe (renomeada, ou endereço digitado) vale como todas.
  const category = shelf.categories.find(({ name }) => name === filters.category)?.id;
  const term = searchable(filters.q.trim());
  const shown = shelf.items.filter((item) => (!category || item.category_id === category)
    && (!filters.kind || item.kind === filters.kind) && (!filters.level || item.level === filters.level)
    && (!filters.free || item.cost === "free") && (!filters.tested || item.tested)
    && (!term || searchable([item.name, item.description, item.alternative_to, ...item.uses, ...item.requirements, item.github?.repo ?? "",
      names.get(item.category_id ?? "") ?? "", optionLabel(shelfKinds, item.kind)].join("\n")).includes(term)));
  return { featured: shown.filter((item) => item.featured), rest: shown.filter((item) => !item.featured), shown: shown.length, total: shelf.items.length };
}
