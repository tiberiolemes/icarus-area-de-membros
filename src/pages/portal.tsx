import { useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Lock, Play } from "lucide-react";
import { edge, errorMessage, rpc, safeUrl, useRpc } from "../api";
import type { PortalCard, PortalCatalog, PortalCourseDetail, PortalLessonDetail } from "../api";
import { useAuth } from "../auth";
import { courseDuration, lessonCount, ratingText } from "../course-format";
import { courseLessonPath, publicCoursePath, publicLessonPath } from "../course-paths";
import { PlanCard } from "../plan-price";
import { dropPortalStatic, memberPath } from "../portal-data";
import { Stars } from "../rating";
import { RichContent } from "../rich-content";
import { Empty, NotFound, Notice, Pager, QueryState, Search } from "../ui";
import { PublicFrame } from "./access";

/**
 * Página do visitante do portal. Com sessão, ou com o portal desligado, vai para o mesmo endereço na área de membros;
 * enquanto a sessão carrega, vale a página do visitante. O conteúdo estático da Edge sai quando há o que mostrar.
 */
export function PortalRoute<T>({ name, args, children, missing = false }: {
  name: string; args: Record<string, unknown>; children: (data: T) => ReactNode;
  /** Endereço fora do formato do portal: com ele ligado, Página não encontrada sem consultar o servidor. */
  missing?: boolean;
}) {
  const { pathname, search } = useLocation();
  const { session } = useAuth();
  // O contexto vem na ilha da Edge com o portal ligado; desligado, é o único pedido antes de ir para a área, como hoje.
  const context = useRpc<{ portal_enabled?: boolean }>("app_public_context");
  const open = !session && context.data?.portal_enabled === true, live = open && !missing;
  // A chave é a do useRpc, a mesma da ilha #portal-data; ao buscar ou paginar, a lista anterior fica até a nova chegar.
  const query = useQuery({ queryKey: [name, args], queryFn: () => rpc<T>(name, args), enabled: live, placeholderData: keepPreviousData });
  const pending = !session && (context.isPending || (live && query.isPending));
  useLayoutEffect(() => {
    if (!pending) dropPortalStatic();
    return () => dropPortalStatic();
  }, [pending]);
  const member = memberPath(pathname);
  const error = query.error as { code?: string; message?: string } | null;
  if (session || (context.data && !open) || error?.message === "Portal indisponível.") return <Navigate replace to={member + search} />;
  // Sem o contexto, nem a moldura do visitante: o carregando, ou a falha com nova tentativa.
  if (!context.data) return <QueryState query={context}>{null}</QueryState>;
  return (
    <PublicFrame portal={{ returnTo: member }}>
      {/* Recusa do servidor (curso ou aula indisponível) é página inexistente; queda de conexão mostra o erro com nova tentativa. */}
      {missing || error?.code === "P0001" ? <div className="access"><NotFound to="/" label="Ver todos os cursos" /></div>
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

const signIn = (back: string) => "/entrar?returnTo=" + encodeURIComponent(back);
/** Cadastro aberto na instalação; a mesma consulta da moldura do visitante. */
const useRegistration = () => !!useRpc<{ registration_enabled?: boolean }>("app_public_context").data?.registration_enabled;
/** "Criar conta" só com o cadastro aberto; sem ele, "Entrar". Os dois voltam a `back`. */
function SignupLink({ back }: { back: string }) {
  return useRegistration() ? <Link className="button primary" to={"/cadastro?returnTo=" + encodeURIComponent(back)}>Criar conta</Link>
    : <Link className="button primary" to={signIn(back)}>Entrar</Link>;
}

function PortalPlans({ course }: { course: PortalCourseDetail["course"] }) {
  if (course.access_mode === "subscribers") return <section className="portal-plans">
    <p>Este curso faz parte da assinatura da plataforma.</p><Link className="button primary" to="/checkout">Ver planos</Link>
  </section>;
  if (course.access_mode === "members") return <section className="portal-plans">
    <p>Este curso é liberado para quem tem conta.</p><SignupLink back={"/app" + publicCoursePath(course.slug)} />
  </section>;
  if (!course.unlock_plans.length) return null;
  const single = course.unlock_plans.length === 1;
  return <section className="portal-plans" aria-labelledby="portal-plans-title">
    <h2 id="portal-plans-title">Planos que liberam este curso</h2>
    <div className="plan-cards">{course.unlock_plans.map((plan) => <PlanCard plan={plan} key={plan.id}>
      <Link className="button primary" to={"/checkout?plano=" + encodeURIComponent(plan.slug)} aria-label={single ? undefined : "Comprar " + plan.name}>
        {single ? "Comprar este curso" : "Comprar"}
      </Link>
    </PlanCard>)}</div>
  </section>;
}

/** A página do curso na marcação de coursePage (supabase/functions/portal/html.ts), para a troca do HTML estático não mexer no layout. */
function PortalCourseView({ data }: { data: PortalCourseDetail }) {
  const { course, modules, testimonials } = data;
  const preview = modules.flatMap((m) => m.sections.flatMap((s) => s.lessons.filter((lesson) => lesson.preview).map((lesson) => publicLessonPath(course.slug, m.slug, lesson.id))))[0];
  return <article className="portal-course">
    <header className="portal-hero">
      <PortalCover course={course} />
      <h1>{course.title}</h1>
      <PortalRating rating={course.rating} />
      <div className="portal-description"><RichContent content={course.description} /></div>
      <PortalMeta course={course} />
      {preview && <p className="portal-cta"><Link className="button primary" to={preview}><Play size={18} aria-hidden="true" />Assistir à prévia</Link></p>}
    </header>
    <PortalPlans course={course} />
    <section className="portal-syllabus" aria-labelledby="portal-syllabus-title">
      <h2 id="portal-syllabus-title">Conteúdo do curso</h2>
      {modules.map((m) => <div key={m.slug}>
        <h3>{m.title}</h3>
        {m.sections.filter((section) => section.lessons.length).map((section, index) => <div key={index}>
          {!section.is_default && <h4>{section.title}</h4>}
          <ol>{section.lessons.map((lesson) => <li key={lesson.id}>
            {/* A aula fechada leva a entrar e, depois, à mesma aula na área de membros. */}
            <Link to={lesson.preview ? publicLessonPath(course.slug, m.slug, lesson.id) : signIn(courseLessonPath(course.slug, m.slug, lesson.id))}>
              {lesson.preview ? <Play size={18} aria-hidden="true" /> : <Lock size={18} aria-label="Aula fechada" />}
              <span>{lesson.title}</span>
              {lesson.duration_seconds > 0 && <small>{Math.ceil(lesson.duration_seconds / 60)} min</small>}
              {lesson.preview && <span className="portal-lesson-state">Prévia</span>}
            </Link>
          </li>)}</ol>
        </div>)}
      </div>)}
    </section>
    {testimonials.length > 0 && <section className="portal-testimonials" aria-labelledby="portal-testimonials-title">
      <h2 id="portal-testimonials-title">O que dizem os alunos</h2>
      <ul>{testimonials.map((item, index) => <li key={index}><figure>
        <Stars value={item.stars} label={`Nota ${item.stars} de 5`} />
        <blockquote>{item.comment}</blockquote>
        {item.name && <figcaption>{item.name}</figcaption>}
      </figure></li>)}</ul>
    </section>}
  </article>;
}

export function PortalCourse() {
  const { curso = "" } = useParams();
  // A chave troca a página ao mudar de curso: a consulta guarda os dados anteriores, que seriam de outro curso.
  return <PortalRoute<PortalCourseDetail> key={curso} name="app_portal_course" args={{ p_slug: curso }}>
    {(data) => <PortalCourseView data={data} />}
  </PortalRoute>;
}

const embedHosts: Record<string, string[]> = { youtube: ["www.youtube-nocookie.com"], bunny: ["iframe.mediadelivery.net", "player.mediadelivery.net"] };
/** Mídia da prévia sem conta. Como o player do membro, YouTube e Bunny no iframe e todo outro provedor como arquivo. */
function PreviewPlayer({ lesson }: { lesson: PortalLessonDetail["lesson"] }) {
  const { pathname } = useLocation();
  const media = useQuery({
    queryKey: ["media", "preview", lesson.id],
    queryFn: () => edge<{ url: string; expires_at: string; provider: string }>("media", { kind: "preview", id: lesson.id }),
    staleTime: 0,
    gcTime: 0,
  });
  // Pela mensagem, nunca pelo código: a demo recusa com 400 P0001 e a Edge, com 404 FILE_UNAVAILABLE, nos mesmos textos.
  if (media.error?.message === "Portal indisponível.") return <Navigate replace to={memberPath(pathname)} />;
  const audio = lesson.type === "audio", url = safeUrl(media.data?.url);
  const embed = !audio && url && embedHosts[media.data?.provider ?? ""]?.includes(new URL(url).hostname);
  const file = {
    controls: true, controlsList: "nodownload", src: url, "aria-label": lesson.title,
    // A URL vale 120 s: vencida, o erro pede outra.
    onError: () => { if (media.data && Date.now() > new Date(media.data.expires_at).getTime()) void media.refetch(); },
  };
  return <div className={`portal-player${audio ? " is-audio" : ""}`}>
    {media.isPending ? <p role="status">Preparando a prévia…</p>
      : media.error ? <div className="portal-player-error">
        <Notice error>{errorMessage(media.error)}</Notice>
        <button type="button" onClick={() => media.refetch()}>Tentar de novo</button>
      </div>
      : !url ? <Notice error>Não foi possível abrir a prévia agora. Tente de novo mais tarde.</Notice>
      : embed ? <iframe src={url} title={lesson.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      : audio ? <audio {...file} /> : <video {...file} playsInline />}
  </div>;
}

/** A aula de prévia na marcação de lessonPage (html.ts): sem comentários, notas, materiais, progresso nem avaliação. */
function PortalLessonView({ data }: { data: PortalLessonDetail }) {
  const { lesson, course, module } = data;
  const registration = useRegistration();
  return <article className="portal-lesson">
    <p className="portal-trail"><Link to={publicCoursePath(course.slug)}>{course.title}</Link> · {module.title}</p>
    <h1>{lesson.title}</h1>
    {lesson.has_media && <PreviewPlayer lesson={lesson} />}
    <div className="portal-description"><RichContent content={lesson.body} /></div>
    <aside className="portal-signup" aria-labelledby="portal-signup-title">
      <h2 id="portal-signup-title">Continue o curso</h2>
      <p>{registration ? "Crie sua conta ou entre" : "Entre"} para assistir às aulas fechadas.</p>
      <SignupLink back={courseLessonPath(course.slug, module.slug, lesson.id)} />
      <Link className="button" to={publicCoursePath(course.slug)}>Ver o curso</Link>
    </aside>
  </article>;
}

// O id da aula como em routes.lesson (supabase/functions/portal/index.ts); o `%7E` já chega aqui como `~`.
const lessonId = /^~[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function PortalLesson() {
  const { aula = "" } = useParams();
  return <PortalRoute<PortalLessonDetail> key={aula} name="app_portal_lesson" args={{ p_id: aula.slice(1) }} missing={!lessonId.test(aula)}>
    {(data) => <PortalLessonView data={data} />}
  </PortalRoute>;
}
