import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Copy, ExternalLink } from "lucide-react";
import { cache, edge, useRpc } from "../api";
import { brandAssetUrl } from "../brand";
import {
  byShelfName, filterShelf, githubImage, optionLabel, pushedText, readShelfFilters, shelfCosts, shelfKinds, shelfLevels, starsText,
  verificationPrompt, type Shelf, type ShelfItem,
} from "../shelf";
import { Action, Empty, QueryState, Search } from "../ui";
import { PortalRoute } from "./portal";

const copyFailure = "Não foi possível copiar agora. Confira a permissão da área de transferência do navegador.";

/** Cartão na marcação do contrato, a mesma do HTML da Edge portal; bloco, linha ou selo sem conteúdo não aparece. */
function ShelfCard({ item, category }: { item: ShelfItem; category?: string }) {
  // O endereço que falhou, e não o cartão: a prévia nova do mesmo item volta a aparecer.
  const [failed, setFailed] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const title = `shelf-item-${item.id}`;
  const { github } = item;
  // O GitHub gera a prévia do repositório; a dos outros sites é a cópia da og:image guardada no Storage pela Edge shelf,
  // só com o prefixo shelf/, como no HTML da Edge portal.
  const thumb = github ? githubImage(github.repo) : item.preview_path?.startsWith("shelf/") ? brandAssetUrl(item.preview_path) : null;
  // Só a área de transferência local; a falha (permissão negada, página sem HTTPS) vira a frase do Action.
  const copy = (text: string, done: string) => async () => {
    setCopied("");
    try { await navigator.clipboard.writeText(text); } catch { throw new Error(copyFailure); }
    setCopied(done);
  };
  // O rótulo não muda enquanto copia: a cópia é instantânea e o nome acessível continua o mesmo.
  const link = <><Copy size={18} aria-hidden="true" />Copiar link <span className="sr-only">de {item.name}</span></>;
  const prompt = <><Copy size={18} aria-hidden="true" />Copiar pedido de verificação para a sua IA <span className="sr-only">sobre {item.name}</span></>;
  const meta = [optionLabel(shelfCosts, item.cost), github?.stars != null && starsText(github.stars), github?.pushed_at && pushedText(github.pushed_at)];
  return (
    <li className="shelf-card">
      <article aria-labelledby={title}>
        <p className="shelf-eyebrow">
          {category && <span>{category}</span>}
          <span className="shelf-kind">{optionLabel(shelfKinds, item.kind)}</span>
          {item.tested && <span className="badge shelf-tested">Testado por mim</span>}
        </p>
        {thumb && thumb !== failed && <img className="shelf-thumb" src={thumb} alt="" loading="lazy" width="1200" height="600"
          referrerPolicy="no-referrer" onError={() => setFailed(thumb)} />}
        <h3 id={title}>{item.name}</h3>
        {github && <p className="shelf-repo">{github.repo}</p>}
        {item.alternative_to && <p className="shelf-alternative">Alternativa a {item.alternative_to}</p>}
        <p className="shelf-description">{item.description}</p>
        {item.uses.length > 0 && <div className="shelf-block">
          <h4>Para que serve</h4>
          <ul>{item.uses.map((use, index) => <li key={index}>{use}</li>)}</ul>
        </div>}
        {item.getting_started && <div className="shelf-block">
          <h4>Como começar</h4>
          <pre className="shelf-start">{item.getting_started}</pre>
        </div>}
        <div className="shelf-block">
          <h4>Precisa de</h4>
          <ul className="shelf-tags">
            <li>{optionLabel(shelfLevels, item.level)}</li>
            {item.requirements.map((requirement, index) => <li key={index}>{requirement}</li>)}
          </ul>
        </div>
        <p className="shelf-meta">{meta.filter(Boolean).join(" · ")}</p>
        <div className="shelf-actions">
          <a className="button primary" href={item.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={18} aria-hidden="true" />Abrir <span className="sr-only">{item.name}, em nova aba</span>
          </a>
          <Action keepFocus busyLabel={link} run={copy(item.url, "Link copiado.")}>{link}</Action>
          <Action keepFocus busyLabel={prompt} run={copy(verificationPrompt(item), "Pedido copiado. Cole na sua IA.")}>{prompt}</Action>
          <span className="shelf-copied" role="status">{copied}</span>
        </div>
      </article>
    </li>
  );
}

function ShelfSection({ id, title, items, categories }: { id: string; title: string; items: ShelfItem[]; categories: Map<string, string> }) {
  return (
    <section className="shelf-section" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul className="shelf-grid">
        {items.map((item) => <ShelfCard key={item.id} item={item} category={categories.get(item.category_id ?? "")} />)}
      </ul>
    </section>
  );
}

// Marca da aba: a Edge shelf roda no máximo uma vez a cada 10 minutos, mesmo trocando de página e voltando.
let githubRefresh = 0;

/** A página do membro e a do visitante: busca e filtros no endereço, sem consultar o servidor de novo. Com item do GitHub
 * vencido, pede a rodada da Edge shelf sem esperar nem mostrar nada; com dado novo, lê `refreshKey` de novo. */
export function ShelfView({ data, refreshKey }: { data: Shelf; refreshKey: readonly unknown[] }) {
  useEffect(() => {
    if (!data.github_due || Date.now() - githubRefresh < 10 * 60_000) return;
    githubRefresh = Date.now();
    // O catch também cobre o corpo fora do formato (nulo), que faria o then lançar.
    edge<{ updated: number }>("shelf").then(({ updated }) => { if (updated > 0) void cache.invalidateQueries({ queryKey: refreshKey }); }).catch(() => {});
  }, [data.github_due]); // refreshKey é fixo em cada página
  const [params, setParams] = useSearchParams();
  const filters = readShelfFilters(params);
  const { featured, rest, shown, total } = filterShelf(data, filters);
  const categories = [...data.categories].sort(byShelfName);
  const names = new Map(data.categories.map(({ id, name }) => [id, name]));
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { state: { keepFocus: true } });
  }
  return (
    <div className="shelf" data-tour="shelf">
      <section className="shelf-hero">
        <h1>{data.name}</h1>
        {data.intro && <p>{data.intro}</p>}
      </section>
      {total === 0 ? <Empty><p>Nenhum item publicado ainda.</p></Empty> : <>
        <div className="shelf-tools">
          <Search initial={filters.q} label="Buscar itens" placeholder="Buscar por nome, uso ou requisito" variant="stitch" onSearch={(value) => change("q", value)} />
          <div className="shelf-filters">
            {/* A categoria do endereço que não existe mais vale como todas, e a seleção mostra isso. */}
            <select aria-label="Filtrar por categoria" value={categories.some(({ name }) => name === filters.category) ? filters.category : ""}
              onChange={(event) => change("categoria", event.target.value)}>
              <option value="">Todas as categorias</option>
              {categories.map(({ id, name }) => <option key={id} value={name}>{name}</option>)}
            </select>
            <select aria-label="Filtrar por tipo" value={filters.kind} onChange={(event) => change("tipo", event.target.value)}>
              <option value="">Todos os tipos</option>
              {shelfKinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select aria-label="Filtrar por nível" value={filters.level} onChange={(event) => change("nivel", event.target.value)}>
              <option value="">Todos os níveis</option>
              {shelfLevels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <label className="check">
              <input type="checkbox" checked={filters.free} onChange={(event) => change("gratis", event.target.checked ? "1" : "")} />Sem custo
            </label>
            <label className="check">
              <input type="checkbox" checked={filters.tested} onChange={(event) => change("testados", event.target.checked ? "1" : "")} />Só os testados
            </label>
          </div>
        </div>
        <p className="shelf-count" role="status">Mostrando {shown} de {total}</p>
        {featured.length > 0 && <ShelfSection id="shelf-featured" title="Comece por estas" items={featured} categories={names} />}
        {rest.length > 0 && <ShelfSection id="shelf-rest" title={featured.length ? "Outras indicações" : "Indicações"} items={rest} categories={names} />}
        {shown === 0 && <Empty>
          <p>Nenhum item corresponde à busca e aos filtros.</p>
          <button type="button" onClick={() => setParams({})}>Limpar filtros</button>
        </Empty>}
      </>}
    </div>
  );
}

export function PortalShelf() {
  return <PortalRoute<Shelf> name="app_portal_shelf" args={{}}>{(data) => <ShelfView data={data} refreshKey={["app_portal_shelf", {}]} />}</PortalRoute>;
}

export function MemberShelf() {
  const query = useRpc<Shelf>("app_shelf");
  return <QueryState query={query}>{query.data && <ShelfView data={query.data} refreshKey={["app_shelf", {}]} />}</QueryState>;
}
