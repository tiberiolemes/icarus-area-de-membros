import { useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { rpc } from "../api";
import type { PortalCard, PortalCatalog } from "../api";
import { useAuth } from "../auth";
import { courseDuration, lessonCount, ratingText } from "../course-format";
import { publicCoursePath } from "../course-paths";
import { dropPortalStatic, memberPath } from "../portal-data";
import { Empty, NotFound, Pager, QueryState, Search } from "../ui";
import { PublicFrame } from "./access";

/**
 * Página do visitante do portal. Com sessão, ou com o portal desligado, vai para o mesmo endereço na área de membros;
 * enquanto a sessão carrega, vale a página do visitante. O conteúdo estático da Edge sai quando há o que mostrar.
 */
export function PortalRoute<T>({ name, args, children }: { name: string; args: Record<string, unknown>; children: (data: T) => ReactNode }) {
  const { pathname, search } = useLocation();
  const { session } = useAuth();
  // A chave é a do useRpc, a mesma da ilha #portal-data; ao buscar ou paginar, a lista anterior fica até a nova chegar.
  const query = useQuery({ queryKey: [name, args], queryFn: () => rpc<T>(name, args), enabled: !session, placeholderData: keepPreviousData });
  const pending = !session && query.isPending;
  useLayoutEffect(() => {
    if (!pending) dropPortalStatic();
    return () => dropPortalStatic();
  }, [pending]);
  const member = memberPath(pathname);
  const error = query.error as { code?: string; message?: string } | null;
  if (session || error?.message === "Portal indisponível.") return <Navigate replace to={member + search} />;
  return (
    <PublicFrame portal={{ returnTo: member }}>
      {/* Recusa do servidor (curso ou aula indisponível) é página inexistente; queda de conexão mostra o erro com nova tentativa. */}
      {error?.code === "P0001" ? <div className="access"><NotFound to="/" label="Ver todos os cursos" /></div>
        : <QueryState query={query}>{query.data !== undefined && children(query.data)}</QueryState>}
    </PublicFrame>
  );
}

/** Capa enviada pela rota pública da Edge; sem capa, ou se ela não carregar, a capa tipográfica com o nome. */
export function PortalCover({ course }: { course: Pick<PortalCard, "slug" | "title" | "cover_id" | "cover_focus"> }) {
  const [failed, setFailed] = useState(false);
  return course.cover_id && !failed ? (
    <img className="portal-cover" src={`/portal-arquivos/capa/${encodeURIComponent(course.slug)}/${encodeURIComponent(course.cover_id)}`}
      alt="" style={{ objectPosition: course.cover_focus }} onError={() => setFailed(true)} />
  ) : (
    <span className="portal-cover portal-cover-type" aria-hidden="true"><span>{course.title}</span></span>
  );
}

export function PortalMeta({ course }: { course: Pick<PortalCard, "module_count" | "lesson_count" | "duration_seconds"> }) {
  const parts = [`${course.module_count} ${course.module_count === 1 ? "módulo" : "módulos"}`, lessonCount(course.lesson_count),
    course.duration_seconds > 0 ? courseDuration(course.duration_seconds) : ""];
  return <p className="portal-meta">{parts.filter(Boolean).join(" · ")}</p>;
}

/** O servidor só manda a nota com 5 avaliações ou mais. */
export function PortalRating({ rating }: { rating: PortalCard["rating"] }) {
  if (!rating) return null;
  const text = ratingText(rating);
  return <p className="portal-rating"><span aria-hidden="true">★ {text.visible}</span><span className="sr-only">{text.spoken}</span></p>;
}

const sorts = { recent: "Mais recentes", title: "Ordem alfabética", duration: "Carga horária" };
/** Os mesmos cortes de catalogArgs na Edge portal (busca até 200 pontos de código, ordem conhecida, página de 1 a 100.000), para a chave bater com a ilha. */
function catalogArgs(params: URLSearchParams) {
  const page = Number(params.get("page") || 1), sort = params.get("ordem") ?? "";
  return {
    p_query: [...(params.get("q") ?? "")].slice(0, 200).join(""),
    p_page: Number.isSafeInteger(page) ? Math.min(100000, Math.max(1, page)) : 1,
    p_sort: Object.hasOwn(sorts, sort) ? sort : "recent",
  };
}

export function PortalHome() {
  const [params, setParams] = useSearchParams();
  const args = catalogArgs(params);
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete("page");
    if (value) next.set(key, value); else next.delete(key);
    setParams(next);
  }
  return (
    <PortalRoute<PortalCatalog> name="app_portal_catalog" args={args}>{(data) => <>
      <section className="portal-hero">
        <h1>{data.title}</h1>
        {data.subtitle && <p>{data.subtitle}</p>}
      </section>
      <div className="portal-tools">
        <Search initial={args.p_query} label="Buscar cursos" placeholder="Buscar no catálogo" variant="stitch" onSearch={(value) => change("q", value)} />
        <select aria-label="Ordenar cursos" value={args.p_sort} onChange={(event) => change("ordem", event.target.value === "recent" ? "" : event.target.value)}>
          {Object.entries(sorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {data.items.length > 0 ? (
        <ul className="portal-grid">
          {data.items.map((course) => (
            <li key={course.slug} className="portal-card">
              <Link to={publicCoursePath(course.slug)}><PortalCover course={course} /><h2>{course.title}</h2></Link>
              <PortalMeta course={course} />
              <PortalRating rating={course.rating} />
              {course.summary && <p className="portal-summary">{course.summary}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          <p>{args.p_query ? "Nenhum curso corresponde à busca." : data.total > 0 ? "Nenhum curso nesta página." : "Nenhum curso publicado no portal."}</p>
          {args.p_query ? <button type="button" onClick={() => change("q", "")}>Limpar busca</button>
            : data.total > 0 && <button type="button" onClick={() => change("page", "")}>Voltar à primeira página</button>}
        </Empty>
      )}
      {data.total > data.page_size && <Pager page={data.page} total={data.total} onChange={(page) => change("page", String(page))} />}
    </>}</PortalRoute>
  );
}
