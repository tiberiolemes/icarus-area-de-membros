import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ComponentProps, ReactNode, Ref } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  ChevronDown,
  ChevronRight,
  Clock,
  Headphones,
  History,
  CheckCircle2,
  Download,
  FileText,
  Folder,
  Lock,
  LockKeyholeOpen,
  Play,
  PanelRightClose,
  PanelRightOpen,
  Search as SearchIcon,
  Star,
  TextAlignStart,
  Circle,
  Check,
} from "lucide-react";
import { AppError, cache, edge, errorMessage, rpc, safeUrl, useRpc } from "../api";
import type { Course, Lesson, Material, Module, UnlockPlan } from "../api";
import { courseLessonPath } from "../course-paths";
import { useAuth, useBootstrap } from "../auth";
import {
  Action,
  Back,
  Empty,
  Heading,
  Modal,
  Notice,
  Progress,
  QueryState,
  settleMs,
} from "../ui";
import { BunnyPlayer } from "../bunny";
import { watchYouTubeEnded } from "../youtube-ended";
import { LessonVideoControls } from "../lesson-video-controls";
import { usePrivateImageQuery } from "../media";
import { CourseFeature, CourseTestimonials, curriculumPercent } from "./catalog";
import { CatalogLaunches } from "./catalog-launches";
import { LessonComments, LessonEngagementActions, LessonEngagementTab, LessonNotes, useLessonEngagement } from "./lesson-engagement";
import { LessonCta, LessonDescription, useLessonPresentation } from "./lesson-presentation";
import { notificationListKey, reconcileNotificationQueries } from "./notifications";
import { RatingForm, Stars } from "../rating";
import { PlanCard } from "../plan-price";
import type { Rating } from "../rating";
import "../lesson-stitch.css";

export { Catalog } from "./catalog";

export type CourseDetail = { course: Course; modules: Module[] };
function moduleProgress(module?: Module) {
  const lessons = module?.sections.flatMap((section) => section.lessons) ?? [];
  return {
    total_lessons: lessons.length,
    completed_lessons: lessons.filter((lesson) => lesson.completed).length,
    duration_seconds: lessons.reduce((sum, lesson) => sum + lesson.duration_seconds, 0),
  };
}
export function Curriculum({course, modules, preferredModule, modulePage}: CourseDetail & {preferredModule?: string | null; modulePage?: boolean}) {
  const initial = modules.find(module => module.slug === preferredModule)
    ?? modules.find(module => module.sections.some(section => section.lessons.some(lesson => lesson.can_access && !lesson.completed)))
    ?? modules[0];
  return <div className="curriculum course-syllabus">
    {modules.map(module => {
      const stats = moduleProgress(module);
      return <details key={module.id} open={module.id === initial?.id}>
      <summary data-tour={module.id === initial?.id ? "course-syllabus" : undefined}>
        <ChevronDown className="syllabus-chevron" size={18} aria-hidden="true" />
        <span>{module.title}<small>{stats.completed_lessons} de {stats.total_lessons} {stats.total_lessons === 1 ? "aula concluída" : "aulas concluídas"}</small></span>
        {!module.can_access && <Lock size={16} aria-label="Acesso restrito" />}
      </summary>
      {!modulePage && <Link className="syllabus-module-link" to={`/app/cursos/${encodeURIComponent(course.slug)}/${encodeURIComponent(module.slug)}`}>Abrir módulo</Link>}
      {module.sections.map(section => <div key={section.id}>
        {!section.is_default && <h3>{section.title}{section.is_bonus && <span className="badge">Bônus</span>}</h3>}
        <ol>{section.lessons.map(lesson => <li key={lesson.id}>
          <Link to={courseLessonPath(course.slug, module.slug, lesson.id)}>
            {lesson.completed ? <CheckCircle2 size={18} aria-label="Concluída" /> :
              lesson.can_access ? <Play size={18} aria-label="Disponível" /> : <Lock size={18} aria-label="Acesso restrito" />}
            <span>{lesson.title}<small>{Math.ceil(lesson.duration_seconds / 60)} min</small></span>
          </Link>
        </li>)}</ol>
      </div>)}
    </details>;
    })}
  </div>;
}
// Mesma regra de app_rate, com os totais da página: 30% das aulas do curso ou a conclusão, com todas as obrigatórias.
const courseRatable = (course: Course) => course.total_lessons > 0 && course.completed_lessons * 10 >= course.total_lessons * 3
  || course.required_lessons > 0 && course.completed_required_lessons === course.required_lessons;
function CourseRating({ course }: { course: Course }) {
  const queryClient = useQueryClient();
  const args = { p_target: "course", p_id: course.id };
  const mine = useRpc<{ stars: number; comment: string } | null>("app_my_rating", args);
  const [open, setOpen] = useState(false);
  const savedAt = useRef(0);
  const portal = useBootstrap().data?.settings.portal_enabled;
  if (mine.data === undefined) return null;
  const label = mine.data ? "Editar avaliação" : "Avaliar curso";
  // Título fixo: o botão muda para Editar avaliação ao salvar, e o diálogo aberto não troca de nome.
  // Logo depois do envio, o segundo clique de um clique duplo que cai no fundo não fecha o sucesso.
  return <Modal title="Avaliação do curso" description={course.title} open={open}
    onOpenChange={(next) => { if (next || Date.now() - savedAt.current >= settleMs) setOpen(next); }}
    trigger={<button type="button" className="catalog-feature-rate"><Star size={18} aria-hidden="true" /> {label}</button>}>
    <RatingForm target="course" id={course.id} initial={mine.data} testimonialNotice={portal ? "public" : true} inDialog
      onSaved={(saved) => {
        savedAt.current = Date.now();
        queryClient.setQueryData(["app_my_rating", args], { stars: saved.stars, comment: saved.comment });
      }} />
  </Modal>;
}
export function CoursePage() {
  const [params] = useSearchParams();
  const role = useBootstrap().data?.profile.role;
  const { curso, modulo } = useParams(),
    query = useRpc<CourseDetail>("app_course", { p_slug: curso }),
    data = query.data,
    modules = modulo
      ? data?.modules.filter((m) => m.slug === modulo)
      : data?.modules;
  // Na página do módulo, os números vêm só das aulas dele, não do curso inteiro.
  const moduleStats = moduleProgress(modules?.[0]);
  return (
    <>
      <Back
        to={modulo ? `/app/cursos/${curso}` : "/app/cursos"}
        label={modulo ? "Voltar ao curso" : "Todos os cursos"}
      />
      <QueryState query={query}>
        {data && (
          <>
            {modulo && modules?.length === 0 ? (
              <>
                <Heading title="Módulo indisponível" />
                <Notice>
                  Este módulo não existe ou não está disponível para seu perfil.
                </Notice>
              </>
            ) : (
              <>
                {modulo ? (
                  <Heading title={modules?.[0]?.title ?? data.course.title}>
                    {moduleStats.total_lessons} {moduleStats.total_lessons === 1 ? "aula" : "aulas"} ·{" "}
                    {Math.ceil(moduleStats.duration_seconds / 60)} minutos
                  </Heading>
                ) : (
                  <CourseFeature course={data.course} modules={data.modules}>
                    {role === "member" && data.course.can_access && courseRatable(data.course) && <CourseRating course={data.course} />}
                  </CourseFeature>
                )}
                {!data.course.can_access ? <AccessRequired plans={data.course.unlock_plans} />
                  : modulo && modules?.[0] && !modules[0].can_access && <AccessRequired plans={modules[0].unlock_plans} module />}
                {modulo && (
                  <Progress
                    value={curriculumPercent(moduleStats)}
                    done={moduleStats.completed_lessons}
                    total={moduleStats.total_lessons}
                  />
                )}
                <div className="course-outline">
                  <h2>{modulo ? "Aulas do módulo" : "Conteúdo do curso"}</h2>
                  <Curriculum course={data.course} modules={modules ?? []} preferredModule={modulo ?? params.get("modulo")} modulePage={Boolean(modulo)} />
                  {!modules?.length && (
                    <Empty>
                      O conteúdo deste curso ainda não está disponível.
                    </Empty>
                  )}
                </div>
                {!modulo && <CourseTestimonials courseId={data.course.id} />}
                {!modulo && data.course.can_access && <CatalogLaunches courseSlug={data.course.slug} />}
              </>
            )}
          </>
        )}
      </QueryState>
    </>
  );
}
// Sem plano para comprar (assinatura, equipe ou nenhum plano ativo), fica o aviso com a lista geral de planos.
export function AccessRequired({ reason, plans = [], module = false }: { reason?: string; plans?: UnlockPlan[]; module?: boolean }) {
  const item = module ? "este módulo" : "este curso";
  if (!plans.length) return (
    <Notice>
      <strong>Conteúdo com acesso restrito</strong>
      <p>
        {reason ??
          "Seu plano atual não libera este conteúdo. Consulte as opções de assinatura disponíveis."}
      </p>
      <Link className="text-action" to="/app/configuracoes?aba=assinatura">Ver planos disponíveis</Link>
    </Notice>
  );
  const single = plans.length === 1;
  return (
    <section className="access-plans" aria-labelledby="access-plans-title">
      <Notice>
        <h2 id="access-plans-title">Conteúdo com acesso restrito</h2>
        <p>{reason ?? (single ? `Compre o plano abaixo para liberar ${item}.` : `Escolha um dos planos abaixo para liberar ${item}.`)}</p>
      </Notice>
      <div className="plan-cards">
        {plans.map((plan) => (
          <PlanCard plan={plan} key={plan.id}>
            <Link className="button primary" to={"/checkout?plano=" + encodeURIComponent(plan.slug)}
              aria-label={single ? undefined : "Comprar " + plan.name}>
              {single ? "Comprar " + item : "Comprar"}
            </Link>
          </PlanCard>
        ))}
      </div>
    </section>
  );
}
type LessonDetail = {
  lesson: Lesson;
  course: Course;
  module: Module;
  materials: Material[];
  position_seconds: number;
  completed: boolean;
  previous_id: string | null;
  next_id: string | null;
  can_access: boolean;
  reason?: string;
};
function mediaTime(seconds: number) {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function PlayerCurriculum({ course, modules, current, hidden, playing, filterRef }: CourseDetail & {
  current: string;
  hidden: boolean;
  playing: boolean;
  filterRef: Ref<HTMLInputElement>;
}) {
  const percent = curriculumPercent(course);
  const [filter, setFilter] = useState("");
  const term = filter.trim().toLocaleLowerCase("pt-BR");
  const matches = (title: string) => title.toLocaleLowerCase("pt-BR").includes(term);
  const visible = modules.map((module, index) => ({
    module,
    index,
    sections: module.sections.map((section) => ({
      ...section,
      lessons: section.lessons.filter((lesson) =>
        matches(module.title) || (!section.is_default && matches(section.title)) || matches(lesson.title),
      ),
    })).filter((section) => !term || section.lessons.length > 0),
  })).filter(({ module, sections }) => !term || matches(module.title) || sections.length > 0);

  return (
    <aside id="lesson-curriculum" className="stitch-curriculum" hidden={hidden} aria-labelledby="lesson-curriculum-title" data-tour="curriculum">
      <div className="stitch-curriculum-head">
        <div className="stitch-curriculum-heading">
          <div>
            <h2 id="lesson-curriculum-title">Conteúdo do curso</h2>
            <small className="stitch-lesson-wide">
              {course.total_lessons} {course.total_lessons === 1 ? "aula" : "aulas"}
              {" • "}{modules.length} {modules.length === 1 ? "módulo" : "módulos"}
            </small>
            <span className="stitch-lesson-mobile stitch-curriculum-caption">
              {percent}% Concluído • {course.total_lessons} {course.total_lessons === 1 ? "aula" : "aulas"}
              {" • "}{modules.length} {modules.length === 1 ? "módulo" : "módulos"}
            </span>
          </div>
          <strong className="stitch-course-progress" aria-label={`${percent}% do curso concluído`}>
            <span>
              {percent}% concluído
            </span>
          </strong>
        </div>
        <progress className="stitch-lesson-mobile stitch-curriculum-progress" max={100} value={percent}
          aria-label="Progresso do curso" />
        <label className="stitch-curriculum-filter">
          <SearchIcon size={16} aria-hidden="true" />
          <span className="stitch-curriculum-field">
            <input
              ref={filterRef}
              type="search"
              aria-label="Filtrar tópicos e aulas"
              placeholder="Filtrar tópicos e aulas..."
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </span>
        </label>
      </div>
      <div className="stitch-curriculum-list">
        {visible.length === 0 && <p role="status" className="stitch-curriculum-empty">Nenhum tópico ou aula encontrado.</p>}
        {visible.map(({ module, index, sections }) => {
          const lessons = module.sections.flatMap((section) => section.lessons);
          const done = lessons.filter((lesson) => lesson.completed).length;
          const activeLesson = lessons.findIndex((lesson) => lesson.id === current) + 1;
          const active = activeLesson > 0;
          const complete = lessons.length > 0 && done === lessons.length;
          const bonus = module.sections.some((section) => section.is_bonus);
          const modulePath = `/app/cursos/${course.slug}/${module.slug}`;
          const rows = (items: Lesson[]) => (
            <ol className="stitch-lesson-list">
              {items.map((lesson) => {
                const selected = lesson.id === current;
                const number = lessons.findIndex((item) => item.id === lesson.id) + 1;
                const prefix = `Aula ${index + 1}.${number}: `;
                const rowTitle = lesson.title.startsWith(prefix) ? lesson.title.slice(prefix.length) || lesson.title : lesson.title;
                const status = selected ? (playing ? "Em reprodução" : "Aula atual") : lesson.completed ? "Assistido" : "";
                return (
                  <li key={lesson.id}>
                    <Link aria-current={selected ? "page" : undefined} to={courseLessonPath(course.slug, module.slug, lesson.id)} data-completed={lesson.completed}>
                      {selected && playing ? <AudioLines size={20} aria-hidden="true" /> : lesson.completed
                        ? <CheckCircle2 className="stitch-lesson-watched" size={20} aria-label="Concluída" />
                        : <Circle className="stitch-lesson-unwatched" size={20} aria-hidden="true" />}
                      <span className="stitch-lesson-wide">
                        <strong title={lesson.title}>{index + 1}.{number} {rowTitle}</strong>
                        <small>
                          {mediaTime(lesson.duration_seconds)} min
                          {status && <span>{` • ${status}`}</span>}
                        </small>
                      </span>
                      <span className="stitch-lesson-mobile">
                        <strong title={lesson.title}>{index + 1}.{number} {rowTitle}</strong>
                      </span>
                      {!lesson.can_access ? <Lock className="stitch-lesson-wide stitch-lesson-list-wide-status" size={18} aria-label="Acesso restrito" />
                        : selected && playing ? <AudioLines className="stitch-lesson-wide stitch-lesson-list-wide-status" size={18} aria-hidden="true" />
                          : selected || lesson.completed ? <Play className="stitch-lesson-wide stitch-lesson-list-wide-status" size={18} aria-hidden="true" />
                            : <LockKeyholeOpen className="stitch-lesson-wide stitch-lesson-list-wide-status" size={18} aria-hidden="true" />}
                      <span className="stitch-lesson-mobile stitch-lesson-list-status">
                        {!lesson.can_access && <Lock size={14} aria-label="Acesso restrito" />}
                        {Math.floor(lesson.duration_seconds / 60)}m
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          );
          return (
            <details key={`${module.id}:${!!term}`} open={active || !!term} className="stitch-module"
              data-current={active} data-completed={complete} data-locked={!module.can_access}>
              <summary>
                <span className="stitch-module-index">
                  {!module.can_access ? <Lock size={16} aria-label="Acesso restrito" /> : complete
                    ? <Check size={16} aria-hidden="true" /> : bonus && !active
                      ? <Star size={16} aria-hidden="true" /> : index + 1}
                </span>
                <span>
                  <small className="stitch-lesson-wide">
                    {active && !complete ? <>
                      Módulo em andamento
                      <span>({Math.floor(done / lessons.length * 100)}%)</span>
                    </> : `Módulo ${index + 1}`}
                    {complete && <span>· Concluído</span>}
                    {bonus && <span className="stitch-module-bonus">Bônus</span>}
                  </small>
                  <strong className="stitch-lesson-wide" title={module.title}>{module.title}</strong>
                  <span className="stitch-lesson-mobile">
                    <strong title={module.title}>Módulo {index + 1}: {module.title}</strong>
                    <small>
                      {complete ? `${done} de ${lessons.length} aulas concluídas`
                        : active ? `${done} de ${lessons.length} aulas • ${Math.floor(done * 100 / lessons.length)}%`
                          : `${lessons.length} ${lessons.length === 1 ? "aula" : "aulas"}`}
                    </small>
                  </span>
                </span>
                {module.can_access
                  ? <ChevronDown size={20} aria-hidden="true" className="stitch-disclosure" />
                  : <span className="stitch-module-restriction">Restrito</span>}
              </summary>
              {module.sections.length === 1
                ? rows(sections[0]?.lessons ?? [])
                : sections.map((section) => {
                if (section.is_default) return <Fragment key={section.id}>{rows(section.lessons)}</Fragment>;
                const all = module.sections.find((item) => item.id === section.id)?.lessons ?? [];
                const completed = all.filter((lesson) => lesson.completed).length;
                return (
                  <details
                    key={section.id}
                    open={!!term || section.lessons.some((lesson) => lesson.id === current)}
                    className="stitch-section"
                  >
                    <summary>
                      <span>{section.title} {section.is_bonus && <span className="badge">Bônus</span>}</span>
                      <small title={`${completed} de ${all.length} aulas concluídas na seção`}>{completed}/{all.length}</small>
                      <ChevronDown size={16} aria-hidden="true" className="stitch-disclosure" />
                      {all.length > 0 && (
                        <progress max={all.length} value={completed} aria-label={`Progresso da seção ${section.title}`} />
                      )}
                    </summary>
                    {rows(section.lessons)}
                  </details>
                );
              })}
              {!active && <Link className="stitch-module-link" to={modulePath}>
                Ver módulo <ArrowRight size={14} aria-hidden="true" />
              </Link>}
            </details>
          );
        })}
      </div>
    </aside>
  );
}

const lessonTabs = ["description", "materials", "comments", "notes"] as const;
const compactLesson = "(max-width: 639px)";

function LessonVideoCover({ courseId }: { courseId: string }) {
  const cover = usePrivateImageQuery("course-cover", courseId);
  const url = safeUrl(cover.data?.url);
  const [loaded, setLoaded] = useState<string>();
  const [failed, setFailed] = useState<string>();

  if (cover.error || !url || failed === url) return null;

  return (
    <div className="stitch-lesson-cover" hidden={loaded !== url} aria-hidden="true">
      <img src={url} alt="" referrerPolicy="no-referrer"
        style={cover.data?.focus ? { objectPosition: cover.data.focus } : undefined}
        onLoad={() => setLoaded(url)} onError={() => setFailed(url)} />
    </div>
  );
}

function LessonProgressAction({ children, run, complete, resume }: {
  children: ReactNode;
  run: () => Promise<void>;
  complete?: boolean;
  resume?: boolean;
}) {
  const focusBadge = useRef(false);
  const completionButton = useCallback((button: HTMLButtonElement | null) => {
    if (button) return () => { focusBadge.current = document.activeElement === button; };
  }, []);

  if (complete) return (
    <span className="badge" tabIndex={-1} ref={(badge) => {
      if (badge && focusBadge.current) {
        focusBadge.current = false;
        badge.focus({ preventScroll: true });
      }
    }}>
      <CheckCircle2 size={18} aria-hidden="true" />
      Aula concluída
    </span>
  );

  return (
    <span className={resume ? "action stitch-lesson-resume" : "action"}>
      <Action bare keepFocus type="button" ref={resume ? undefined : completionButton} primary={!resume} busyLabel={children} run={run}>
        {children}
      </Action>
    </span>
  );
}

function AutoAdvanceSwitch() {
  const bootstrap = useBootstrap();
  const [error, setError] = useState("");
  if (!bootstrap.data) return null;
  const on = !!bootstrap.data.profile.auto_advance;
  return (
    <span className="stitch-auto-advance">
      {/* O erro fica depois do rótulo, como antes: false libera nova tentativa na hora. */}
      <Action bare keepFocus type="button" id="auto-advance" className="notification-switch" role="switch"
        aria-checked={on} aria-labelledby="auto-advance-label" busyLabel={<span aria-hidden="true" />}
        run={async () => {
          setError("");
          try {
            await rpc("app_profile", { p_data: { auto_advance: !on } });
            await bootstrap.refetch({ throwOnError: true });
          } catch (err) {
            setError(errorMessage(err));
            return false;
          }
        }}>
        <span aria-hidden="true" />
      </Action>
      <label id="auto-advance-label" htmlFor="auto-advance">Avançar para a próxima aula automaticamente</label>
      {error && <span role="alert">{error}</span>}
    </span>
  );
}

export function LessonPage() {
  const memberId = useAuth().session?.user.id;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { curso, modulo, aula } = useParams(),
    course = useRpc<CourseDetail>("app_course", { p_slug: curso }),
    module = course.data?.modules.find((m) => m.slug === modulo),
    found = module?.sections.flatMap((section) => section.lessons)
      .find((lesson) => aula?.startsWith("~") ? lesson.id === aula.slice(1) : lesson.slug === aula),
    query = useRpc<LessonDetail>("app_lesson", { p_id: found?.id }, !!found),
    [tab, setTab] = useState<(typeof lessonTabs)[number]>("description"),
    [notesFocus, setNotesFocus] = useState(0),
    [compact, setCompact] = useState(() => window.matchMedia?.(compactLesson).matches ?? false),
    [showList, setShowList] = useState(true),
    [progressError, setProgressError] = useState(""),
    [progressFeedback, setProgressFeedback] = useState(""),
    [playingVideo, setPlayingVideo] = useState<string | null>(null),
    [startedLesson, setStartedLesson] = useState<string | null>(null),
    [playbackChapter, setPlaybackChapter] = useState<{ lessonId: string; start: number | undefined }>(),
    [video, setVideo] = useState<HTMLVideoElement | null>(null),
    [hdVideo, setHdVideo] = useState<HTMLVideoElement | null>(null),
    [seekableVideo, setSeekableVideo] = useState<HTMLVideoElement | null>(null),
    [bunnySeek, setBunnySeek] = useState<{ lessonId: string; url: string; seek: (seconds: number) => void } | null>(null),
    [advance, setAdvance] = useState<{ lessonId: string; path: string; left: number } | null>(null),
    [finishError, setFinishError] = useState(""),
    [youtubeFrame, setYoutubeFrame] = useState<HTMLIFrameElement | null>(null),
    finishing = useRef(false),
    mediaEnded = useRef(() => {}),
    shownLesson = useRef<string>(undefined),
    bunnyPosition = useRef<{ lessonId: string; url: string; seconds: number } | null>(null),
    position = useRef(0),
    lastSaved = useRef(0);
  const curriculumToggle = useRef<HTMLButtonElement>(null);
  const curriculumFilter = useRef<HTMLInputElement>(null);
  const focusBeforeResize = useRef<Element | null>(null);
  const tabs = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const breakpoint = window.matchMedia?.(compactLesson);
    if (!breakpoint) return;
    const onChange = () => {
      focusBeforeResize.current = document.activeElement;
      setCompact(breakpoint.matches);
    };
    breakpoint.addEventListener("change", onChange);
    setCompact(breakpoint.matches);
    return () => breakpoint.removeEventListener("change", onChange);
  }, []);

  useLayoutEffect(() => {
    const previous = focusBeforeResize.current;
    focusBeforeResize.current = null;
    if (!previous || (document.activeElement !== previous && document.activeElement !== document.body)) return;
    const toggle = curriculumToggle.current;
    const filter = curriculumFilter.current;
    if (compact && previous === toggle) filter?.focus();
    if (!compact && !showList && filter?.closest("aside")?.contains(previous)) toggle?.focus();
  }, [compact, showList]);

  useLayoutEffect(() => {
    const rail = tabs.current;
    const notes = rail?.querySelector("#notes-tab");
    if (!notesFocus || !rail || !notes) return;
    const row = rail.getBoundingClientRect();
    const item = notes.getBoundingClientRect();
    if (item.right > row.right) rail.scrollLeft += item.right - row.right;
    else if (item.left < row.left) rail.scrollLeft -= row.left - item.left;
  }, [notesFocus]);

  const data = query.data,
    isAudio = data?.lesson.type === "audio",
    hasMedia = isAudio || data?.lesson.type === "video",
    media = useQuery({
      queryKey: ["media", "lesson", found?.id],
      queryFn: () =>
        edge<{ url: string; expires_at: string; provider: string }>("media", {
          kind: "lesson",
          id: found?.id,
        }),
      enabled: !!data?.can_access && hasMedia,
      retry: false,
      staleTime: 0,
      gcTime: 0,
    });
  const lessonId = data?.can_access ? data.lesson.id : undefined;
  const engagement = useLessonEngagement(lessonId);
  const editorial = useLessonPresentation(lessonId);
  const chapters = editorial.presentation?.chapters;
  const chapterAt = (seconds: number) => chapters?.reduce<number | undefined>(
    (active, { start_seconds }) => start_seconds <= seconds ? start_seconds : active, undefined,
  );
  const activeChapter = playbackChapter?.lessonId === found?.id ? playbackChapter?.start
    : chapterAt(data?.position_seconds ?? 0);
  const bootstrap = useBootstrap();
  const authorName = bootstrap.data?.profile.full_name;
  const autoAdvance = !!bootstrap.data?.profile.auto_advance;
  // Só aluno avalia, e só a aula concluída: a equipe que visualiza a aula não vê as estrelas, que o servidor recusaria.
  const rateable = !!data?.completed && bootstrap.data?.profile.role === "member";
  const ratingArgs = { p_target: "lesson", p_id: lessonId };
  const myRating = useRpc<{ stars: number; comment: string } | null>("app_my_rating", ratingArgs, rateable && !!lessonId);
  const [countdownRating, setCountdownRating] = useState<{ stars?: number; saved?: boolean; error?: string }>();
  const ratingQueue = useRef<Promise<unknown>>(Promise.resolve());
  shownLesson.current = found?.id;
  useEffect(() => {
    position.current = data?.position_seconds ?? 0;
    lastSaved.current = 0;
  }, [found?.id, data?.position_seconds]);
  useEffect(() => {
    setTab("description");
    setNotesFocus(0);
    setProgressError("");
    setProgressFeedback("");
    setPlayingVideo(null);
    setStartedLesson(null);
    setPlaybackChapter(undefined);
    setAdvance(null);
    setFinishError("");
    setCountdownRating(undefined);
  }, [found?.id]);
  useEffect(() => {
    if (!advance || advance.lessonId !== found?.id) return;
    if (advance.left === 0) return void navigate(advance.path);
    const timer = setTimeout(() => setAdvance((current) => current && { ...current, left: current.left - 1 }), 1_000);
    return () => clearTimeout(timer);
  }, [advance, found?.id, navigate]);
  useEffect(() => youtubeFrame ? watchYouTubeEnded(youtubeFrame, () => mediaEnded.current()) : undefined, [youtubeFrame]);
  const storePosition = useCallback(async (id: string, seconds: number) => {
    await rpc("app_progress", { p_lesson_id: id, p_position_seconds: seconds, p_complete: false });
    await queryClient.invalidateQueries({ queryKey: ["app_course", { p_slug: curso }], refetchType: "none" });
  }, [curso, queryClient]);
  useEffect(() => {
    if (!found) return;
    const persist = () => {
      if (data?.can_access && position.current > 0)
        void storePosition(found.id, position.current).catch((error) => setProgressError(errorMessage(error)));
    };
    window.addEventListener("pagehide", persist);
    return () => window.removeEventListener("pagehide", persist);
  }, [found?.id, data?.can_access, storePosition]);
  const lessonPath = (id: string | null) => {
    if (!id || !course.data) return null;
    for (const m of course.data.modules) {
      const lesson = m.sections
        .flatMap((s) => s.lessons)
        .find((l) => l.id === id);
      if (lesson) return courseLessonPath(course.data.course.slug, m.slug, lesson.id);
    }
    return null;
  };
  const previous = lessonPath(data?.previous_id ?? null),
    next = lessonPath(data?.next_id ?? null),
    mediaUrl = safeUrl(media.data?.url),
    bunny =
      !isAudio && media.data?.provider === "bunny" &&
      mediaUrl &&
      ["iframe.mediadelivery.net", "player.mediadelivery.net"].includes(
        new URL(mediaUrl).hostname,
      ),
    youtube =
      !isAudio && media.data?.provider === "youtube" && mediaUrl &&
      new URL(mediaUrl).hostname === "www.youtube-nocookie.com";
  const nextLesson = course.data?.modules.flatMap((m) => m.sections.flatMap((s) => s.lessons)).find((l) => l.id === data?.next_id);
  // Uma função para o botão e para o fim do vídeo: conclui pelo servidor e decide o avanço.
  const finishLesson = async (origin: "button" | "ended") => {
    if (!found) return;
    const result = await rpc<{
      certificate_code?: string;
      certificate_issued?: boolean;
      certificate_reason?: string;
      course_progress_percent: number;
    }>("app_progress", {
      p_lesson_id: found.id,
      p_position_seconds: playbackPosition(),
      p_complete: true,
    });
    if (result.certificate_code && memberId) {
      void reconcileNotificationQueries(queryClient, { queryKey: notificationListKey(memberId) });
    }
    setProgressError("");
    // O código volta também quando o certificado já existia; só certificate_issued diz que esta conclusão emitiu.
    setProgressFeedback(
      result.certificate_issued
        ? "Aula concluída e certificado emitido. Consulte seus certificados."
        : result.course_progress_percent ===
              100 && result.certificate_reason
          ? result.certificate_reason
          : "Conclusão confirmada pelo servidor.",
    );
    await Promise.all([
      query.refetch(),
      course.refetch(),
      cache.invalidateQueries({
        queryKey: ["app_certificates"],
      }),
    ]);
    if (!autoAdvance || result.certificate_issued || !next || !nextLesson?.can_access || shownLesson.current !== found.id) return;
    if (origin === "button") navigate(next);
    else setAdvance({ lessonId: found.id, path: next, left: 5 });
  };
  const onMediaEnded = () => {
    if (!autoAdvance || finishing.current) return;
    finishing.current = true;
    setFinishError("");
    void finishLesson("ended")
      .catch((error) => setFinishError(errorMessage(error)))
      .finally(() => { finishing.current = false; });
  };
  mediaEnded.current = onMediaEnded;
  // Na contagem, só a nota: comentário nulo mantém o que o aluno já escreveu, e a contagem segue.
  const rateInCountdown = (stars: number) => {
    const id = lessonId;
    setCountdownRating({ stars });
    // Em fila, para cliques seguidos gravarem na ordem em que foram feitos.
    ratingQueue.current = ratingQueue.current
      .then(() => rpc<Rating>("app_rate", { ...ratingArgs, p_stars: stars, p_comment: null }))
      .then((saved) => {
        queryClient.setQueryData(["app_my_rating", ratingArgs], { stars: saved.stars, comment: saved.comment });
        if (shownLesson.current === id) setCountdownRating((current) => current?.stars === stars ? { stars, saved: true } : current);
      }, (error) => {
        // Como no sucesso: só a resposta do último clique muda a tela, e nada muda depois que a aula ficou para trás.
        if (shownLesson.current === id) setCountdownRating((current) => current?.stars === stars ? { error: errorMessage(error) } : current);
      });
  };
  const moduleLessons = module?.sections.flatMap((s) => s.lessons) ?? [];
  const moduleDone = moduleLessons.filter((lesson) => lesson.completed).length;
  const moduleProgress = moduleLessons.length
    ? Math.round((moduleDone / moduleLessons.length) * 100)
    : 0;
  const lessonNumber = moduleLessons.findIndex((lesson) => lesson.id === found?.id) + 1;
  const moduleNumber = (course.data?.modules.findIndex((item) => item.id === module?.id) ?? -1) + 1;
  const mediaLabel = isAudio ? "áudio" : "vídeo";
  const currentVideo = !bunny && !youtube && mediaUrl && video?.currentSrc === mediaUrl ? video : null;
  const readyBunnySeek = bunny && bunnySeek?.lessonId === lessonId && bunnySeek?.url === mediaUrl ? bunnySeek.seek : undefined;
  const seekTo = currentVideo && seekableVideo === currentVideo ? (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    for (let i = 0; i < currentVideo.seekable.length; i++)
      if (seconds >= currentVideo.seekable.start(i) && seconds <= currentVideo.seekable.end(i)) {
        currentVideo.currentTime = seconds;
        return;
      }
  } : readyBunnySeek;
  const notePosition = currentVideo ? () => {
    const seconds = currentVideo.currentTime;
    return currentVideo.readyState >= 1 && Number.isFinite(seconds) ? seconds : null;
  } : readyBunnySeek ? () => {
    const current = bunnyPosition.current;
    return current && current.lessonId === lessonId && current.url === mediaUrl ? current.seconds : null;
  } : undefined;
  const playbackPosition = () => notePosition?.() ?? position.current;

  const savePosition = (lessonId: string, seconds: number) =>
    void storePosition(lessonId, seconds).catch((error) => setProgressError(errorMessage(error)));
  const trackPosition = (seconds: number) => {
    if (!found) return;
    position.current = seconds;
    if (chapters?.length) {
      const start = chapterAt(seconds);
      setPlaybackChapter((chapter) => chapter?.lessonId === found.id && chapter.start === start
        ? chapter
        : { lessonId: found.id, start });
    }
    if (Date.now() - lastSaved.current >= 15_000) {
      lastSaved.current = Date.now();
      savePosition(found.id, seconds);
    }
  };
  const nativeMedia: ComponentProps<"video"> = {
    controls: true,
    controlsList: "nodownload",
    src: mediaUrl ?? undefined,
    "aria-label": data?.lesson.title,
    onLoadedMetadata: (event) => {
      event.currentTarget.currentTime = data?.position_seconds ?? 0;
    },
    onError: () => {
      if (media.data && Date.now() > new Date(media.data.expires_at).getTime())
        void media.refetch();
    },
    onTimeUpdate: (event) => trackPosition(event.currentTarget.currentTime),
    onEnded: onMediaEnded,
    onPause: () => {
      if (!found) return;
      lastSaved.current = Date.now();
      savePosition(found.id, position.current);
    },
  };
  return (
    <div className="lesson-stitch">
      <QueryState query={course}>
        {course.data && !found ? (
          <>
            <Back to={`/app/cursos/${curso}/${modulo}`} label="Voltar ao módulo" />
            <Heading title="Aula indisponível" />
            <Notice>A aula não existe ou não está publicada para você.</Notice>
          </>
        ) : found && (
          <QueryState query={query}>
            {data && (
              <>
                <header className="stitch-lesson-toolbar">
                  <div className="stitch-lesson-toolbar-inner">
                    <div className="stitch-lesson-context">
                      <Link className="button stitch-icon-button" to={`/app/cursos/${curso}/${modulo}`} state={{ restoreScroll: true }} aria-label="Voltar ao módulo" title="Voltar ao módulo">
                        <ArrowLeft size={18} aria-hidden="true" />
                      </Link>
                      <div>
                        <nav className="stitch-lesson-crumbs" aria-label="Localização da aula">
                          <Link to="/app/cursos">Cursos</Link>
                          <ChevronRight size={12} aria-hidden="true" />
                          <Link to={`/app/cursos/${curso}`} title={data.course.title}>{data.course.title}</Link>
                          <ChevronRight size={12} aria-hidden="true" />
                          <Link to={`/app/cursos/${curso}/${modulo}`} title={data.module.title}>
                            Módulo {moduleNumber}: {data.module.title}
                          </Link>
                        </nav>
                        <p>
                          Módulo {moduleNumber}: {moduleProgress}% concluído · {moduleDone} de {moduleLessons.length} aulas
                        </p>
                      </div>
                    </div>
                    <div className="stitch-lesson-mobile stitch-lesson-module-progress">
                      <div className="stitch-lesson-mobile-crumbs">
                        <span>Cursos</span><ChevronRight size={12} aria-hidden="true" />
                        <span title={data.course.title}>{data.course.title}</span><ChevronRight size={12} aria-hidden="true" />
                        <span>Módulo {moduleNumber}</span>
                      </div>
                      <div className="stitch-lesson-mobile-summary">
                        <span>Módulo {moduleNumber}: {Math.floor(moduleDone * 100 / moduleLessons.length)}% concluído • {moduleDone} de {moduleLessons.length} aulas</span>
                        {moduleLessons.length <= 8 && <span className="stitch-lesson-progress-dots" aria-hidden="true">
                          {moduleLessons.map(({ id, completed }) => <i key={id} data-completed={completed} />)}
                        </span>}
                      </div>
                      <progress max={moduleLessons.length} value={moduleDone} aria-label={`Progresso do módulo ${moduleNumber}`} />
                    </div>
                    <nav className="stitch-lesson-nav" aria-label="Navegação entre aulas">
                      <button type="button" className="stitch-icon-button stitch-curriculum-toggle"
                        ref={curriculumToggle} hidden={compact} aria-expanded={showList} aria-controls="lesson-curriculum"
                        aria-label={showList ? "Ocultar conteúdos" : "Mostrar conteúdos"}
                        title={showList ? "Ocultar conteúdos" : "Mostrar conteúdos"}
                        onClick={() => setShowList(!showList)}
                      >
                        {showList ? <PanelRightClose size={18} aria-hidden="true" /> : <PanelRightOpen size={18} aria-hidden="true" />}
                      </button>
                      {previous && <Link className="button" to={previous} aria-label="Aula anterior"><ArrowLeft size={18} aria-hidden="true" />
                        <span className="stitch-lesson-wide">Aula anterior</span><span className="stitch-lesson-mobile">Anterior</span>
                      </Link>}
                      {next && <Link className="button primary" to={next} aria-label="Próxima aula">
                        <span className="stitch-lesson-wide">Próxima aula</span><span className="stitch-lesson-mobile">Próxima aula</span>
                        <ArrowRight size={18} aria-hidden="true" />
                      </Link>}
                    </nav>
                  </div>
                </header>
                <div className={`stitch-lesson-grid${showList ? " with-curriculum" : ""}`}>
                  <div className="stitch-lesson-main">
                    {data.can_access && hasMedia && (
                      <div className={`stitch-lesson-media${isAudio ? " is-audio" : ""}`} data-tour="player">
                        {media.isPending ? <p role="status">Preparando {mediaLabel} autorizado…</p> : media.error ? (
                          <div className="stitch-media-error">
                            <Notice error>
                              {media.error instanceof AppError && media.error.code === "CONFIGURATION_REQUIRED"
                                ? `Não foi possível carregar o ${mediaLabel} agora. Tente de novo; se continuar, avise o suporte.`
                                : errorMessage(media.error)}
                            </Notice>
                            <button type="button" onClick={() => media.refetch()}>Tentar carregar {mediaLabel}</button>
                          </div>
                        ) : mediaUrl ? (
                          bunny ? (
                            <BunnyPlayer
                              key={found.id}
                              title={data.lesson.title}
                              url={mediaUrl}
                              initialPosition={data.position_seconds}
                              onPosition={(seconds) => {
                                bunnyPosition.current = { lessonId: found.id, url: mediaUrl, seconds };
                                trackPosition(seconds);
                              }}
                              onPause={() => savePosition(found.id, position.current)}
                              onSeekReady={(seek) => setBunnySeek((current) =>
                                seek ? { lessonId: found.id, url: mediaUrl, seek }
                                  : current?.lessonId === found.id && current.url === mediaUrl ? null : current
                              )}
                              onEnded={onMediaEnded}
                            />
                          ) : youtube ? (
                            <iframe
                              key={found.id}
                              ref={setYoutubeFrame}
                              src={mediaUrl}
                              title={data.lesson.title}
                              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                              allowFullScreen
                              referrerPolicy="strict-origin-when-cross-origin"
                            />
                          ) : isAudio ? (
                            <><Headphones size={24} aria-hidden="true" /><audio key={mediaUrl} {...nativeMedia} /></>
                          ) : (
                            <>
                              <video
                                key={`${found.id}:${mediaUrl}`}
                                ref={setVideo}
                                {...nativeMedia}
                                playsInline
                                onLoadedMetadata={(event) => {
                                  nativeMedia.onLoadedMetadata?.(event);
                                  setSeekableVideo(event.currentTarget.seekable.length > 0 ? event.currentTarget : null);
                                }}
                                onProgress={(event) => setSeekableVideo(event.currentTarget.seekable.length > 0 ? event.currentTarget : null)}
                                onEmptied={() => setSeekableVideo(null)}
                                onPlay={() => {
                                  setStartedLesson(found.id);
                                  setPlayingVideo(mediaUrl);
                                }}
                                onPause={(event) => {
                                  setPlayingVideo(null);
                                  nativeMedia.onPause?.(event);
                                }}
                                onEnded={(event) => {
                                  setPlayingVideo(null);
                                  nativeMedia.onEnded?.(event);
                                }}
                                onResize={({ currentTarget }) => setHdVideo(currentTarget.videoHeight >= 720 ? currentTarget : null)}
                              />
                              {media.data?.provider === "supabase" && data.course.cover_url && startedLesson !== found.id && (
                                <LessonVideoCover key={data.course.id} courseId={data.course.id} />
                              )}
                              <LessonVideoControls video={video} />
                            </>
                          )
                        ) : <Notice>O servidor não retornou um {mediaLabel} autorizado. Procure o suporte.</Notice>}
                      </div>
                    )}
                    {advance?.lessonId === found.id && (
                      <div className="stitch-auto-advance-countdown">
                        <p aria-live="polite">Próxima aula em {advance.left} {advance.left === 1 ? "segundo" : "segundos"}</p>
                        <button type="button" className="primary" onClick={() => navigate(advance.path)}>Ir agora</button>
                        <button type="button" onClick={() => setAdvance(null)}>Cancelar</button>
                        {rateable && <div className="stitch-auto-advance-rating">
                          <span aria-hidden="true">Avalie esta aula</span>
                          <Stars value={countdownRating?.stars ?? myRating.data?.stars ?? 0} onChange={rateInCountdown} label="Avalie esta aula" />
                          {countdownRating?.saved && <span role="status"><Check size={16} aria-hidden="true" /> Avaliação enviada.</span>}
                          {countdownRating?.error && <span role="alert">{countdownRating.error}</span>}
                        </div>}
                      </div>
                    )}
                    {data.can_access && media.data?.provider === "local-demo" && (
                      <Notice>Mídia de demonstração local. Não é conteúdo de produção.</Notice>
                    )}
                    <section className="stitch-lesson-meta" data-tour={data.can_access && !hasMedia ? "player" : undefined}>
                      <div>
                        <div className="stitch-lesson-facts">
                          <span className="stitch-lesson-number">
                            Aula {moduleNumber}.{lessonNumber}
                          </span>
                          <span>
                            <Clock size={16} aria-hidden="true" />
                            {Math.floor(data.lesson.duration_seconds / 60)}m {data.lesson.duration_seconds % 60}s
                          </span>
                          {!hasMedia && <span><FileText size={15} aria-hidden="true" />Leitura</span>}
                          {currentVideo && hdVideo === currentVideo && (
                            <div className="stitch-lesson-mobile stitch-lesson-hd">
                              HD
                            </div>
                          )}
                        </div>
                        <h1 tabIndex={-1}>{data.lesson.title}</h1>
                        {editorial.presentation?.subtitle && (
                          <p className="stitch-lesson-subtitle">{editorial.presentation.subtitle}</p>
                        )}
                      </div>
                      {data.can_access && (
                        <div className="stitch-lesson-actions" key={found.id}>
                          <LessonProgressAction
                            complete={data.completed}
                            run={() => finishLesson("button")}
                          >
                            <CheckCircle2 size={20} aria-hidden="true" />
                            <span>Marcar como concluída</span>
                          </LessonProgressAction>
                          {lessonId && <LessonEngagementActions lessonId={lessonId} onOpenNotes={() => {
                            setTab("notes");
                            setNotesFocus((request) => request + 1);
                          }} />}
                          <LessonProgressAction resume
                            run={async () => {
                              await storePosition(found.id, playbackPosition());
                              await query.refetch();
                              setProgressError("");
                              setProgressFeedback(
                                "Ponto de retomada confirmado pelo servidor.",
                              );
                            }}
                          >
                            <span className="stitch-resume-icon" title="Salvar ponto de retomada">
                              <History size={20} aria-hidden="true" />
                              <span className="sr-only">Salvar ponto de retomada</span>
                            </span>
                          </LessonProgressAction>
                          <AutoAdvanceSwitch />
                        </div>
                      )}
                    </section>
                    {!data.can_access ? (course.data!.course.can_access
                      ? <AccessRequired reason={data.reason} plans={module?.unlock_plans} module />
                      : <AccessRequired reason={data.reason} plans={course.data!.course.unlock_plans} />) : (
                      <>
                        {progressError && (
                          <Notice error>Ponto de retomada não confirmado. {progressError} Use Salvar ponto de retomada para tentar novamente.</Notice>
                        )}
                        {progressFeedback && <Notice>{progressFeedback}</Notice>}
                        {finishError && (
                          <Notice error>A aula não foi marcada como concluída. {finishError} Use Marcar como concluída para tentar de novo.</Notice>
                        )}
                        {/* Durante a contagem, só as estrelas dela; o comentário fica para quando o aluno voltar à aula. */}
                        {rateable && lessonId && advance?.lessonId !== found.id && (
                          <section className="stitch-lesson-rating" aria-labelledby="lesson-rating-title">
                            <h2 id="lesson-rating-title">Avalie esta aula</h2>
                            <QueryState query={myRating}>
                              <RatingForm key={lessonId} target="lesson" id={lessonId} initial={myRating.data}
                                onSaved={(saved) => queryClient.setQueryData(["app_my_rating", ratingArgs], { stars: saved.stars, comment: saved.comment })} />
                            </QueryState>
                          </section>
                        )}
                        <div className="stitch-lesson-deck">
                          <div
                            className="stitch-lesson-tabs"
                            ref={tabs}
                            role="tablist"
                            aria-label="Conteúdo da aula"
                            onKeyDown={(event) => {
                              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                              event.preventDefault();
                              const focused = lessonTabs.findIndex((key) => `${key}-tab` === (event.target as HTMLElement).id);
                              const index = focused < 0 ? lessonTabs.indexOf(tab) : focused;
                              const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? lessonTabs.length - 1
                                : (index + lessonTabs.length + (event.key === "ArrowRight" ? 1 : -1)) % lessonTabs.length;
                              const nextTab = lessonTabs[nextIndex];
                              setTab(nextTab);
                              event.currentTarget.querySelector<HTMLButtonElement>(`#${nextTab}-tab`)?.focus();
                            }}
                          >
                            <button type="button" id="description-tab" role="tab" aria-label="Descrição da aula" aria-selected={tab === "description"}
                              aria-controls="lesson-description" tabIndex={tab === "description" ? 0 : -1}
                              onClick={() => setTab("description")}>
                              <TextAlignStart size={18} aria-hidden="true" />
                              <span>Descrição</span>
                            </button>
                            <button type="button" id="materials-tab" role="tab"
                              aria-label={`Materiais e downloads ${data.materials.length}`} aria-selected={tab === "materials"}
                              aria-controls="lesson-materials" tabIndex={tab === "materials" ? 0 : -1}
                              onClick={() => setTab("materials")}>
                              <Folder size={18} aria-hidden="true" />
                              <span>Materiais</span>
                              <span className="stitch-lesson-tab-count">{data.materials.length}</span>
                            </button>
                            <LessonEngagementTab tab="comments" active={tab === "comments"} id="comments-tab"
                              panelId="lesson-comments" count={engagement.error ? undefined : engagement.data?.comments_count}
                              onOpen={() => setTab("comments")} />
                            <LessonEngagementTab tab="notes" active={tab === "notes"} id="notes-tab"
                              panelId="lesson-notes" onOpen={() => setTab("notes")} />
                          </div>
                          <section id="lesson-description" role="tabpanel" aria-labelledby="description-tab"
                            hidden={tab !== "description"} tabIndex={0}>
                            <LessonDescription {...editorial} body={data.lesson.body} onSeek={seekTo} activeChapter={activeChapter} />
                          </section>
                          <section id="lesson-materials" role="tabpanel" aria-labelledby="materials-tab"
                            hidden={tab !== "materials"} tabIndex={0}>
                            {tab === "materials" && <MaterialList materials={data.materials} />}
                          </section>
                          {lessonId && <>
                            <section id="lesson-comments" role="tabpanel" aria-labelledby="comments-tab"
                              hidden={tab !== "comments"} tabIndex={0}>
                              <LessonComments lessonId={lessonId} active={tab === "comments"} authorName={authorName} />
                            </section>
                            <section id="lesson-notes" role="tabpanel" aria-labelledby="notes-tab"
                              hidden={tab !== "notes"} tabIndex={0}>
                              <LessonNotes lessonId={lessonId} active={tab === "notes"} focusRequest={notesFocus}
                                getPositionSeconds={notePosition} onSeek={seekTo} />
                            </section>
                          </>}
                        </div>
                        <LessonCta cta={editorial.presentation?.cta} />
                      </>
                    )}
                  </div>
                  {course.data && <PlayerCurriculum key={found.id} {...course.data} current={found.id}
                    hidden={!compact && !showList} playing={!!mediaUrl && mediaUrl === playingVideo} filterRef={curriculumFilter} />}
                </div>
              </>
            )}
          </QueryState>
        )}
      </QueryState>
    </div>
  );
}
export function MaterialList({ materials }: { materials: Material[] }) {
  return materials.length ? (
    <ul className="file-list">
      {materials.map((material) => (
        <li key={material.id}>
          <FileText aria-hidden="true" />
          <div>
            <strong>{material.name}</strong>
            <p>{material.description}</p>
            <small>
              {material.file_type} · {formatBytes(material.size_bytes)}
            </small>
          </div>
          {material.can_access ? (
            <Action
              run={async () => {
                const media = await edge<{ url: string }>("media", {
                  kind: "material",
                  id: material.id,
                });
                const url = safeUrl(media.url);
                if (!url)
                  throw new Error("O servidor não retornou um arquivo válido.");
                const anchor = document.createElement("a");
                anchor.href = url;
                anchor.download = material.name;
                anchor.target = "_blank";
                anchor.rel = "noopener noreferrer";
                anchor.click();
              }}
            >
              <Download size={18} />
              Baixar
            </Action>
          ) : (
            <Link className="text-action" to="/app/configuracoes?aba=assinatura">Consultar acesso</Link>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <Empty>Nenhum material disponível nesta seção.</Empty>
  );
}
export const formatBytes = (size: number) =>
  size < 1024
    ? `${size} B`
    : size < 1024 ** 2
      ? `${(size / 1024).toFixed(1)} KB`
      : `${(size / 1024 ** 2).toFixed(1)} MB`;
