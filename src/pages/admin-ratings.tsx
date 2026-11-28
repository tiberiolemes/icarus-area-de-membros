import { useId, useState } from "react";
import { Star } from "lucide-react";
import { cache, date, errorMessage, rpc, useRpc, type Page } from "../api";
import { useBootstrap } from "../auth";
import { periodDays, ReportPeriodPicker, type ReportPeriod } from "../report-period";
import { Empty, Field, Pager, QueryState } from "../ui";
import { text, useAll } from "./admin-data";
import { AdminSurface } from "./admin-surface";
import "./admin-ratings.css";

const targets = { course: "Curso", lesson: "Aula", event: "Encontro" } as const;
type Rating = {
  id: string; target: keyof typeof targets; target_title: string; course_title: string | null;
  stars: number; comment: string; featured: boolean; member_name: string; created_at: string; updated_at: string;
};
type Ratings = Page<Rating> & { summary: { count: number; average: number | null; distribution: number[] } };
const average = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const starsLabel = (stars: number) => `${stars} ${stars === 1 ? "estrela" : "estrelas"}`;

function Stars({ value }: { value: number }) {
  return <span className="rating-stars" role="img" aria-label={`${value} de 5 estrelas`}>
    {[1, 2, 3, 4, 5].map((star) => <Star key={star} size={18} aria-hidden="true" fill={star <= value ? "currentColor" : "none"} />)}
  </span>;
}

function FeatureSwitch({ rating }: { rating: Rating }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <div className="rating-feature">
    <button type="button" className="notification-switch" role="switch" aria-checked={rating.featured} aria-labelledby={id}
      aria-disabled={busy || undefined} onClick={async () => {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          // A versão lida: se o aluno editou o comentário depois, o servidor recusa e a lista traz o texto novo.
          await rpc("app_admin_rating_feature", { p_id: rating.id, p_featured: !rating.featured, p_updated_at: rating.updated_at });
        } catch (err) {
          setError(errorMessage(err));
        }
        await cache.invalidateQueries({ queryKey: ["app_admin_ratings"] });
        setBusy(false);
      }}><span aria-hidden="true" /></button>
    <span id={id}>Mostrar como depoimento</span>
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function AdminRatings() {
  const admin = useBootstrap().data?.profile.role === "admin";
  const [target, setTarget] = useState("");
  const [courseId, setCourseId] = useState("");
  const [period, setPeriod] = useState<ReportPeriod>({ id: "overall" });
  const [page, setPage] = useState(1);
  const courses = useAll("courses").data ?? [];
  const [from, through] = periodDays(period);
  const query = useRpc<Ratings>("app_admin_ratings", {
    p_target: target || null, p_course_id: courseId || null, p_from: from || null, p_through: through || null, p_page: page,
  });
  const result = query.data;
  return (
    <AdminSurface section="avaliacoes" trail={["Administração", "Avaliações"]} title="Avaliações"
      description="Acompanhe as notas e os comentários dos alunos sobre cursos, aulas e encontros."
      action={<ReportPeriodPicker tour="admin-ratings-period" value={period} overall onChange={(next) => { setPeriod(next); setPage(1); }} />}>
      <div className="admin-filters" data-tour="admin-ratings">
        <div className="admin-list-filters">
          <Field label="Tipo">
            <select value={target} onChange={(event) => {
              setTarget(event.target.value);
              if (event.target.value === "event") setCourseId("");
              setPage(1);
            }}>
              <option value="">Todos os tipos</option>
              <option value="course">Cursos</option>
              <option value="lesson">Aulas</option>
              <option value="event">Encontros</option>
            </select>
          </Field>
          <Field label="Curso">
            <select value={courseId} disabled={target === "event"} onChange={(event) => { setCourseId(event.target.value); setPage(1); }}>
              <option value="">Todos os cursos</option>
              {[...courses].sort((left, right) => text(left, "title").localeCompare(text(right, "title"), "pt-BR"))
                .map((course) => <option key={course.id} value={course.id}>{text(course, "title")}</option>)}
            </select>
          </Field>
        </div>
      </div>
      <QueryState query={query}>
        {result && <>
          <dl className="admin-metrics" aria-label="Resumo das avaliações">
            <div><dt>Média</dt><dd>
              <strong>{result.summary.average === null ? "Sem nota" : average.format(result.summary.average)}</strong><small>de 5 estrelas</small>
            </dd></div>
            <div><dt>Avaliações</dt><dd><strong>{result.summary.count}</strong><small>de alunos</small></dd></div>
            <div className="rating-distribution"><dt>Distribuição</dt><dd><ol>
              {[5, 4, 3, 2, 1].map((stars) => <li key={stars}>
                <span>{starsLabel(stars)}</span>
                <progress aria-hidden="true" max={Math.max(1, result.summary.count)} value={result.summary.distribution[stars - 1]} />
                <b>{result.summary.distribution[stars - 1]}</b>
              </li>)}
            </ol></dd></div>
          </dl>
          <section className="settings-panel" aria-labelledby="ratings-list">
            <h2 id="ratings-list">Notas e comentários</h2>
            {result.items.length ? <div className="rating-list">
              {result.items.map((rating) => <article className="rating-item" key={rating.id}>
                <header>
                  <strong>{rating.member_name || "Aluno sem nome"}</strong>
                  <time dateTime={rating.updated_at}>{date(rating.updated_at)}</time>
                </header>
                <p className="rating-target">{[targets[rating.target], rating.target_title, rating.target === "lesson" && rating.course_title].filter(Boolean).join(" · ")}</p>
                <Stars value={rating.stars} />
                <p className="rating-comment" data-empty={!rating.comment || undefined}>{rating.comment || "Sem comentário"}</p>
                {admin && rating.target === "course" && rating.comment ? <FeatureSwitch rating={rating} />
                  : rating.featured && <span className="badge">Depoimento na página do curso</span>}
              </article>)}
            </div> : <Empty>Nenhuma avaliação para os filtros escolhidos.</Empty>}
            {(page > 1 || result.total > 20) && <Pager page={page} total={result.total} onChange={setPage} />}
          </section>
        </>}
      </QueryState>
    </AdminSurface>
  );
}
