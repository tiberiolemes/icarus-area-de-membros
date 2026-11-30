import type { Certificate, Post, Profile, Ticket } from "../src/api";
import { accessScreenProblem, trimAccessText, type AccessScreen } from "../src/access-screen";
import { byShelfName, trimShelfText } from "../src/shelf";
import { demoAccounts } from "./accounts";
import roteiro from "./roteiro.txt?raw";
import { accessScreenModel, certificateModel, date, demoId, futureDay, legalVersions, material, plans, seed, shelfModel, spaces, videoUrl, type Row, type ShelfRow } from "./fixtures";
export { demoAccounts } from "./accounts";

export const url = "https://demo.icarus.invalid";
export const key = "simulacao-local-sem-credencial";
const stateKey = "icarus-static-demo-data-v4";
const state = (() => {
  try {
    const saved = sessionStorage.getItem(stateKey);
    return saved ? JSON.parse(saved) as ReturnType<typeof seed> : seed();
  } catch {
    return seed();
  }
})();

type Args = Record<string, unknown>;
const str = (value: unknown) => String(value ?? "");
const matches = (pattern: string, ...fields: unknown[]) =>
  fields.some((field) => str(field).toLocaleLowerCase("pt-BR").includes(pattern.toLocaleLowerCase("pt-BR")));
const paginate = <T>(all: T[], page: unknown = 1) => {
  const number = Math.max(1, Number(page) || 1);
  return { items: all.slice((number - 1) * 20, number * 20), total: all.length, page: number, page_size: 20 };
};
const store = () => sessionStorage.setItem(stateKey, JSON.stringify(state));
const expires = () => new Date(Date.now() + 3_600_000).toISOString();
let video: Promise<string> | undefined;
let attachment: string | undefined;
// Capa ilustrativa em SVG, com o título de um lado e formas do outro, para o recorte e o foco ficarem visíveis.
const coverArt = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
<rect width="1600" height="900" fill="#18181b"/><circle cx="1300" cy="330" r="250" fill="#3f3f46"/>
<rect x="1010" y="470" width="470" height="300" rx="28" fill="#f4f4f5"/><rect x="1060" y="530" width="260" height="26" rx="13" fill="#18181b"/>
<rect x="1060" y="590" width="370" height="18" rx="9" fill="#a1a1aa"/><rect x="1060" y="630" width="310" height="18" rx="9" fill="#a1a1aa"/>
<rect x="1060" y="690" width="150" height="44" rx="22" fill="#18181b"/>
<text fill="#f4f4f5" font-family="Georgia,'Times New Roman',serif" font-size="118" font-weight="700"><tspan x="100" y="400">Estratégia de</tspan><tspan x="100" y="540">cursos digitais</tspan></text>
<text x="104" y="640" fill="#a1a1aa" font-family="Arial,sans-serif" font-size="44">Capa de demonstração</text></svg>`;
let cover: string | undefined;
function getVideo() {
  return video ??= fetch(videoUrl).then(async (response) => {
    if (!response.ok) throw new Error("Vídeo de demonstração indisponível.");
    return URL.createObjectURL(await response.blob());
  }).catch((error) => {
    video = undefined;
    throw error;
  });
}
const fail = (message: string, status = 400, code = "P0001") => Response.json({ message, code }, { status });
// Vídeo da aula como na Edge media, com o YouTube pelo player sem cookies e o MP4 da demonstração nos outros casos.
const lessonMedia = async (videoId: unknown) => /^[A-Za-z0-9_-]{11}$/.test(str(videoId))
  ? { url: `https://www.youtube-nocookie.com/embed/${str(videoId)}?rel=0&enablejsapi=1`, expires_at: expires(), provider: "youtube" }
  : { url: await getVideo(), expires_at: expires(), provider: "storage" };
const user = (profile: Profile) => ({
  id: profile.id, aud: "authenticated", role: "authenticated", email: profile.email,
  factors: [], app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {},
  created_at: date, email_confirmed_at: date,
});
// Cópia de whiteContrast (src/brand.tsx), porque importar brand.tsx daqui fecharia um ciclo com o await import da demo em api.ts.
function whiteContrast(color: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const c = parseInt(color.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

function token(profile: Profile) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const encode = (part: unknown) => btoa(JSON.stringify(part)).replace(/=+$/, "").replaceAll("+", "-").replaceAll("/", "_");
  const access_token = [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({ sub: profile.id, aud: "authenticated", exp, aal: "aal1", amr: ["password"] }),
    encode("demo"),
  ].join(".");
  return { access_token, refresh_token: profile.id, token_type: "bearer", expires_in: 3600, expires_at: exp, user: user(profile) };
}

const progressOf = (profile: Profile) => state.progress[profile.id] ??= {};
// Como no servidor: a lista traz só os planos ativos na lista; a equipe recebe também os de fora, para as regras de acesso,
// e o link /checkout?plano= acrescenta o plano pedido se ele estiver ativo.
const planList = (staff: boolean, chosen?: unknown) => recordsFor("plans")
  .filter((plan) => plan.active && (plan.listed !== false || staff || plan.id === chosen || plan.slug === chosen));
// Como app_private.unlock_plans: só para o visitante (sem perfil) e o aluno sem acesso, planos ativos e com preço, do mais barato ao mais caro.
const unlockPlans = (course: Row, profile: Profile | null, canAccess: boolean) => canAccess || course.access_mode !== "plans" || (profile !== null && profile.role !== "member") ? []
  : recordsFor("plans").filter((plan) => plan.active && Number(plan.price_cents) > 0 && Array.isArray(course.plan_ids) && course.plan_ids.includes(plan.id))
    .sort((left, right) => Number(left.price_cents) - Number(right.price_cents) || str(left.name).localeCompare(str(right.name), "pt-BR"))
    .map(({ id, slug, name, price_cents, access_months, interest_free }) => ({ id, slug, name, price_cents, access_months, interest_free: !!interest_free }));
// Como no servidor: média, depoimentos e painel só de quem hoje é aluno e não está suspenso. Alunos fictícios não têm conta.
const countsAsMember = (owner: unknown) => {
  const member = state.profiles.find((profile) => profile.id === owner);
  return !member || (member.role === "member" && !member.suspended);
};
const courseRatings = (courseId: unknown) => (state.ratings ?? [])
  .filter((row) => row.target === "course" && row.target_id === courseId && countsAsMember(row.owner));
function courseRating(courseId: unknown) {
  const rows = courseRatings(courseId);
  return rows.length < 5 ? null : { average: Math.round(rows.reduce((sum, row) => sum + Number(row.stars), 0) * 10 / rows.length) / 10, count: rows.length };
}
const testimonials = (courseId: unknown) => courseRatings(courseId).filter((row) => row.featured)
  .sort((left, right) => str(right.updated_at).localeCompare(str(left.updated_at))).slice(0, 6).map((row) => {
    const parts = str(state.profiles.find((member) => member.id === row.owner)?.full_name ?? row.member_name).trim().split(/\s+/);
    const name = parts.length > 1 ? `${parts[0]} ${parts.at(-1)!.charAt(0).toLocaleUpperCase("pt-BR")}.` : parts[0];
    return { stars: Number(row.stars), comment: str(row.comment), name };
  });
function courseDetail(course: Row, profile: Profile) {
  const canAccess = course.access_mode !== "plans" || profile.role === "admin" ||
    (Array.isArray(course.plan_ids) && course.plan_ids.includes(plans[0].id));
  const progress = progressOf(profile);
  const modules = state.records.modules.filter((module) => module.course_id === course.id && module.status === "published").map((module) => ({
    ...module, can_access: canAccess,
    sections: state.records.sections.filter((section) => section.module_id === module.id)
      .sort((left, right) => Number(left.order_index) - Number(right.order_index)).map((section) => ({
      ...section,
      lessons: state.records.lessons.filter((lesson) => lesson.section_id === section.id && lesson.status === "published")
        .map((lesson) => ({ ...lesson, can_access: canAccess || !!lesson.is_preview, completed: !!progress[lesson.id]?.completed,
          position_seconds: progress[lesson.id]?.position_seconds ?? 0 })),
    })),
  }));
  const lessons = modules.flatMap((module) => module.sections.flatMap((section) => section.lessons));
  const done = lessons.filter((lesson) => lesson.completed).length;
  const dto = {
    ...course, can_access: canAccess, cover_url: course.cover_url ?? null, certificate_enabled: !!course.certificate_enabled, required_lessons: lessons.length,
    completed_required_lessons: done, total_lessons: lessons.length, completed_lessons: done,
    progress_percent: lessons.length ? Math.floor(done * 100 / lessons.length) : 0,
    duration_seconds: lessons.reduce((total, lesson) => total + Number((lesson as Row).duration_seconds ?? 0), 0),
    rating: courseRating(course.id), unlock_plans: unlockPlans(course, profile, canAccess),
  };
  return { course: dto, modules, lessons };
}
const publishedCourses = () => state.records.courses.filter((course) => course.status === "published");
// Como app_private.plain_text: tags viram espaço, as entidades comuns são decodificadas (&amp; por último) e o excesso vira reticências.
function plainText(html: unknown, max: number) {
  const text = [...str(html).replace(/<[^>]*>/g, " ").replaceAll("&nbsp;", " ").replaceAll("&lt;", "<").replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&").replace(/\s+/g, " ").trim()];
  return text.length > max ? text.slice(0, max - 1).join("") + "…" : text.join("");
}
const byOrder = (left: Row, right: Row) => Number(left.order_index) - Number(right.order_index);
// Como app_private.portal_course e portal_preview: curso publicado fora de Esconder do portal público e só módulos,
// seções e aulas publicados.
const portalCurriculum = (course: Row) => recordsFor("modules").filter((row) => row.course_id === course.id && row.status === "published").sort(byOrder)
  .map((module) => ({ module, sections: recordsFor("sections").filter((row) => row.module_id === module.id && row.status === "published").sort(byOrder)
    .map((section) => ({ section, lessons: recordsFor("lessons").filter((row) => row.section_id === section.id && row.status === "published").sort(byOrder) })) }));
const portalPreviews = (course: Row) => portalCurriculum(course).flatMap(({ module, sections }) =>
  sections.flatMap(({ lessons }) => lessons.filter((lesson) => lesson.is_preview).map((lesson) => ({ module, lesson }))));
function portalCard(course: Row) {
  const curriculum = portalCurriculum(course);
  const lessons = curriculum.flatMap(({ sections }) => sections.flatMap((section) => section.lessons));
  // A demonstração não tem envios: a capa fica sem id e o cartão mostra a capa tipográfica.
  return { slug: str(course.slug), title: str(course.title), summary: plainText(course.description, 160), cover_id: null, cover_focus: str(course.cover_focus ?? "50% 50%"),
    module_count: curriculum.length, lesson_count: lessons.length, duration_seconds: lessons.reduce((total, lesson) => total + Number(lesson.duration_seconds ?? 0), 0),
    rating: courseRating(course.id) };
}
// Prateleira da sessão; o estado salvo antes da 2.18.0 recebe a da fixture. O módulo começa desligado.
const shelf = () => state.shelf ??= shelfModel();
const shelfOn = () => state.installation.modules?.shelf === true;
// Como app_private.shelf_json: sem admin, só publicados e só categorias com item publicado. A demonstração não consulta
// o GitHub nem os sites, então nada vence e nenhum item tem prévia.
function shelfJson(admin = false) {
  const { categories, items } = shelf();
  const shown = admin ? items : items.filter((item) => item.status === "published");
  return {
    name: state.installation.shelf_name ?? "Prateleira", intro: state.installation.shelf_intro ?? "", github_due: false,
    categories: categories.filter((category) => admin || shown.some((item) => item.category_id === category.id)).sort(byShelfName)
      .map((category) => admin ? { ...category, item_count: items.filter((item) => item.category_id === category.id).length } : category),
    items: shown.map(({ status, ...item }) => ({ ...item, preview_path: null, ...admin ? { status } : {} })),
  };
}
const shelfKeys = ["name", "url", "kind", "category_id", "description", "uses", "alternative_to", "getting_started", "level", "requirements", "cost",
  "tested", "featured", "status"];
const textList = (value: unknown): value is string[] => Array.isArray(value) && value.every((entry) => typeof entry === "string");
const points = (text: string) => [...text].length;
// O mesmo cálculo da coluna gerada github_repo.
const githubRepo = (url: string) =>
  /^https:\/\/(?:www\.)?github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99})(?:[/?#]|$)/.exec(url)?.[1].replace(/\.git$/, "") || null;
// Como app_admin_save_shelf_item: chaves e tipos primeiro, depois cada campo na ordem das chaves.
function saveShelfItem(a: Args) {
  const data = shelf(), raw = a.p_item;
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).some((key) => !shelfKeys.includes(key))) return fail("Campos não permitidos.");
  const s = raw as Record<string, unknown>;
  if (shelfKeys.some((key) => !(key in s))
    || ["name", "url", "kind", "description", "alternative_to", "getting_started", "level", "cost", "status"].some((key) => typeof s[key] !== "string")
    || !textList(s.uses) || !textList(s.requirements) || typeof s.tested !== "boolean" || typeof s.featured !== "boolean"
    || !(s.category_id === null || (typeof s.category_id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s.category_id)))
    || (s.status !== "draft" && s.status !== "published")) return fail("Item inválido. Confira os campos.");
  const list = (value: string[]) => value.map((entry) => trimShelfText(entry)).filter(Boolean);
  const item = {
    name: trimShelfText(str(s.name)), url: trimShelfText(str(s.url)), kind: str(s.kind), category_id: s.category_id as string | null,
    description: trimShelfText(str(s.description)), uses: list(s.uses as string[]), alternative_to: trimShelfText(str(s.alternative_to)),
    getting_started: trimShelfText(str(s.getting_started), true), level: str(s.level), requirements: list(s.requirements as string[]), cost: str(s.cost),
    tested: s.tested as boolean, featured: s.featured as boolean, status: s.status as ShelfRow["status"],
  };
  if (!item.name || points(item.name) > 80) return fail("Informe o nome do item, com até 80 caracteres.");
  if (points(item.url) > 500 || !/^https:\/\/[^\s/?#@]+([/?#]\S*)?$/.test(item.url)) return fail("Informe o link do item, começando com https://, com até 500 caracteres.");
  if (!["app", "skill", "terminal", "library", "model", "components", "mcp", "plugin", "data", "tool"].includes(item.kind)) return fail("Escolha um dos tipos.");
  if (item.category_id !== null && !data.categories.some((category) => category.id === item.category_id)) return fail("Categoria indisponível.");
  if (!item.description || points(item.description) > 200) return fail("Informe a descrição, com até 200 caracteres.");
  if (item.uses.length > 3 || item.uses.some((use) => points(use) > 120)) return fail("Para que serve tem até 3 usos, com até 120 caracteres cada.");
  if (points(item.alternative_to) > 80) return fail("Alternativa a tem até 80 caracteres.");
  if (points(item.getting_started) > 1000) return fail("Como começar tem até 1.000 caracteres.");
  if (!["easy", "medium", "advanced"].includes(item.level)) return fail("Escolha o nível: Fácil, Médio ou Avançado.");
  if (item.requirements.length > 6 || item.requirements.some((requirement) => points(requirement) > 40)) return fail("Informe até 6 requisitos, com até 40 caracteres cada.");
  if (!["free", "freemium", "paid"].includes(item.cost)) return fail("Escolha o custo: Grátis, Freemium ou Pago.");
  // Link novo descarta os números do antigo, como no banco.
  const github = () => { const repo = githubRepo(item.url); return repo ? { repo, stars: null, pushed_at: null } : null; };
  if (a.p_id == null) {
    if (data.items.length >= 200) return fail("O limite é de 200 itens. Exclua um item para cadastrar outro.");
    const row = { id: crypto.randomUUID(), ...item, github: github() };
    data.items.push(row);
    return { id: row.id };
  }
  const current = data.items.find((row) => row.id === a.p_id);
  if (!current) return fail("Item indisponível.");
  Object.assign(current, item, current.url === item.url ? {} : { github: github() });
  return { id: current.id };
}
// As cinco RPCs do visitante, com as mesmas recusas do servidor; a demonstração começa com o portal desligado.
function portal(name: string, a: Args) {
  if (!state.installation.portal_enabled) return fail("Portal indisponível.");
  const courses = publishedCourses().filter((course) => !course.portal_hidden);
  switch (name) {
    case "app_portal_catalog": {
      const query = a.p_query ?? "", page = a.p_page ?? 1, sort = a.p_sort ?? "recent";
      if (typeof query !== "string" || query.length > 200 || !Number.isInteger(page) || Number(page) < 1 || Number(page) > 100000
        || !["recent", "title", "duration"].includes(str(sort))) return fail("Filtro de cursos inválido.");
      const cards = courses.filter((course) => matches(query, course.title, course.description)).map(portalCard);
      if (sort === "title") cards.sort((left, right) => left.title.localeCompare(right.title, "pt-BR"));
      if (sort === "duration") cards.sort((left, right) => right.duration_seconds - left.duration_seconds || left.title.localeCompare(right.title, "pt-BR"));
      return { title: str(state.installation.portal_title ?? "Cursos"), subtitle: str(state.installation.portal_subtitle ?? ""), ...paginate(cards, page) };
    }
    case "app_portal_course": {
      const course = courses.find((row) => row.slug === a.p_slug);
      if (!course) return fail("Curso indisponível.");
      return {
        course: { ...portalCard(course), description: str(course.description), access_mode: course.access_mode, unlock_plans: unlockPlans(course, null, false) },
        modules: portalCurriculum(course).map(({ module, sections }) => ({ slug: module.slug, title: module.title,
          sections: sections.map(({ section, lessons }) => ({ title: section.title, is_bonus: !!section.is_bonus, is_default: !!section.is_default,
            lessons: lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, duration_seconds: Number(lesson.duration_seconds ?? 0), type: lesson.type,
              preview: !!lesson.is_preview })) })) })),
        testimonials: testimonials(course.id),
      };
    }
    case "app_portal_lesson": {
      for (const course of courses) {
        const found = portalPreviews(course).find(({ lesson }) => lesson.id === a.p_id);
        if (!found) continue;
        const { module, lesson } = found;
        return { lesson: { id: lesson.id, title: lesson.title, body: str(lesson.body), type: lesson.type, duration_seconds: Number(lesson.duration_seconds ?? 0),
          has_media: ["video", "audio"].includes(str(lesson.type)) && !!(lesson.video_id || lesson.storage_path) },
          course: { slug: course.slug, title: course.title }, module: { slug: module.slug, title: module.title } };
      }
      return fail("Aula indisponível.");
    }
    case "app_portal_sitemap":
      return { courses: courses.map((course) => ({ slug: course.slug,
        previews: portalPreviews(course).map(({ module, lesson }) => ({ module_slug: module.slug, id: lesson.id })) })), shelf: shelfOn() };
    case "app_portal_shelf": return shelfOn() ? shelfJson() : fail("Prateleira indisponível.");
    default: return fail("Esta operação exige uma instalação do Icarus.", 501);
  }
}
type CourseTotals = ReturnType<typeof courseDetail>["course"];
// Como no servidor: conclusão é ter todas as obrigatórias concluídas, e o curso é avaliável aos 30% ou na conclusão.
const concluded = (course: CourseTotals) => course.required_lessons > 0 && course.completed_required_lessons === course.required_lessons;
const ratable = (course: CourseTotals) => course.total_lessons > 0 && course.completed_lessons * 10 >= course.total_lessons * 3 || concluded(course);
const findLesson = (id: unknown, profile: Profile) => {
  for (const record of publishedCourses()) {
    const { course, modules } = courseDetail(record, profile);
    for (const module of modules) {
      const lessons = module.sections.flatMap((section) => section.lessons);
      const index = lessons.findIndex((lesson) => lesson.id === id);
      if (index < 0) continue;
      const lesson = lessons[index];
      return { course, module, lesson, can_access: lesson.can_access, reason: lesson.can_access ? null : "Acesso restrito",
        previous_id: lessons[index - 1]?.id ?? null, next_id: lessons[index + 1]?.id ?? null,
        position_seconds: progressOf(profile)[lesson.id]?.position_seconds ?? 0, completed: lesson.completed,
        materials: material.lesson_ids?.includes(lesson.id) ? [material] : [] };
    }
  }
  return null;
};
// Estado salvo antes do modelo global de certificado ganha o modelo padrão.
const model = () => state.installation.certificate ??= certificateModel();
const certificate = (course: Row, profile: Profile): Certificate => ({
  id: course.id, code: profile.id.replaceAll("-", "") + course.id.replaceAll("-", "").slice(-16), student_name: profile.full_name,
  course_title: str(course.title), duration_minutes: Math.max(1, Math.ceil(Number(course.duration_seconds) / 60)),
  issued_at: date, revoked_at: null, demo: true,
  signer_name: str(course.signer_name ?? model().signer_name), signer_title: str(course.signer_title ?? model().signer_title),
});
const earned = (profile: Profile) => publishedCourses().map((record) => courseDetail(record, profile).course)
  .filter((course) => course.certificate_enabled && course.progress_percent === 100)
  .map((course) => certificate(course, profile));
const moderationStatus: Readonly<Record<string, string | undefined>> = {
  approve: "approved", reject: "rejected", hide: "hidden", remove: "removed",
};
const recordsFor = (entity: string): Row[] => {
  if (entity === "profiles") return state.profiles as unknown as Row[];
  if (entity === "posts") return state.posts as unknown as Row[];
  if (entity === "replies") return state.replies;
  if (entity === "tickets") return state.tickets as unknown as Row[];
  if (entity === "legal_versions") return legalVersions;
  return state.records[entity] ?? [];
};
function countByStatus(rows: readonly (Row | Ticket)[]) {
  const counts: Record<string, number> = {};
  for (const row of rows) counts[str(row.status)] = (counts[str(row.status)] ?? 0) + 1;
  return counts;
}
const deletable = ["lessons", "sections", "modules", "materials", "material_folders"];
const lessonLinks = (row: Row) => Array.isArray(row.lesson_ids) ? row.lesson_ids.map(String) : [];
// Mesmo alcance de app_private.delete_scope: a pasta leva as subpastas; órfão é o material cujas aulas caem todas.
function deleteScope(entity: string, id: string) {
  if (!deletable.includes(entity)) return fail("Esta entidade não pode ser excluída.");
  if (!recordsFor(entity).some((row) => row.id === id)) return fail("Registro indisponível.");
  const folders = entity === "material_folders" ? [id] : [];
  for (const folder of folders) folders.push(...recordsFor("material_folders").filter((row) => row.parent_id === folder).map((row) => row.id));
  const sections = recordsFor("sections").filter((row) => (entity === "sections" && row.id === id) || (entity === "modules" && row.module_id === id)).map((row) => row.id);
  const lessons = recordsFor("lessons").filter((row) => (entity === "lessons" && row.id === id) || sections.includes(str(row.section_id))).map((row) => row.id);
  return {
    sections, lessons, folders,
    materials: recordsFor("materials").filter((row) => (entity === "materials" && row.id === id) || folders.includes(str(row.folder_id))).map((row) => row.id),
    orphans: recordsFor("materials").filter((row) => lessonLinks(row).length > 0 && lessonLinks(row).every((lesson) => lessons.includes(lesson))).length,
  };
}
const saveRow = (rows: Row[], values: Args, id: string) => {
  const row = rows.find((item) => item.id === id);
  if (row) Object.assign(row, values, { id });
  else rows.unshift({ ...values, id });
  return { id };
};

function dashboard(args: Args) {
  const through = str(args.p_through) || date.slice(0, 10);
  const from = str(args.p_from) || through.slice(0, 8) + "01";
  return {
    from_day: from, through_day: through, observed_at: date,
    new_members: 32, first_activations: 12, revenue_cents: 186000, mrr_cents: 62400, renewals_due: 4,
    completions: 38, completing_members_7d: 12, completing_members_30d: 26,
    posts: state.posts.length, pending_posts: state.posts.filter(({ status }) => status === "pending").length,
    new_tickets: state.tickets.length, open_tickets: state.tickets.filter(({ status }) => status === "open").length,
    answered_tickets: 1, first_response_seconds: 1800,
    acquisition: [8, 17, 7].map((count, index) => ({
      starts_on: from, ends_before: through, new_members: count, first_activations: [2, 7, 3][index],
    })),
    payments: [{ method: "PIX", orders: 12, amount_cents: 186000 }],
  };
}
function call(name: string, a: Args, profile: Profile) {
  const admin = profile.role === "admin";
  const query = str(a.p_query).trim();
  const page = (items: unknown[] = []) => paginate(items, a.p_page);
  const id = str(a.p_id) || crypto.randomUUID();
  const lessonId = str(a.p_lesson_id);
  const lessonKey = `${profile.id}:${lessonId}`;
  const progress = progressOf(profile);
  const ownedNotes = () => state.notes.filter((row) => row.owner === profile.id && row.lesson_id === lessonId);
  const comments = () => state.lessonComments.filter((row) => row.lesson_id === lessonId &&
    ((admin && a.p_review) || row.status === "approved" || row.owner === profile.id));
  const missing = () => fail("Conteúdo indisponível nesta demonstração.");
  if ((name.startsWith("app_admin_") || name.startsWith("app_moderate") || a.p_admin) && !admin)
    return fail("Você não tem permissão para esta ação.", 403, "42501");
  switch (name) {
    case "app_bootstrap": return { profile, plans: planList(["admin", "instructor", "moderator"].includes(profile.role)),
      settings: { ...state.installation, shelf_name: state.installation.shelf_name ?? "Prateleira" } };
    case "app_touch_session": return { expires_at: expires(), warning_seconds: 60 };
    case "app_profile":
      Object.assign(profile, a.p_data, { role: profile.role, id: profile.id });
      return profile;
    case "app_catalog_showcase":
    case "app_catalog": {
      const cards = publishedCourses().map((record) => {
        const { course, modules } = courseDetail(record, profile);
        const targets = modules.flatMap((module) => module.sections.flatMap((section) => section.lessons.filter((lesson) => lesson.can_access).map((lesson) => ({
          id: lesson.id, title: (lesson as Row).title, module_title: (module as Row).title,
          module_slug: (module as Row).slug, position_seconds: progress[lesson.id]?.position_seconds ?? 0,
          completed: lesson.completed,
        }))));
        const state = !course.can_access ? "restricted" : course.progress_percent === 100 ? "completed"
          : course.completed_lessons || targets.some((target) => target.position_seconds > 0) ? "ongoing" : "available";
        const target = targets.find((lesson) => lesson.position_seconds && !lesson.completed) ??
          targets.find((lesson) => !lesson.completed) ?? targets[0];
        return { ...course, state, module_count: modules.length, target: target ?? null };
      });
      if (a.p_sort === "title") cards.sort((left, right) => str((left as Row).title).localeCompare(str((right as Row).title), "pt-BR"));
      if (a.p_sort === "progress") cards.sort((left, right) => right.progress_percent - left.progress_percent);
      if (a.p_sort === "duration") cards.sort((left, right) => right.duration_seconds - left.duration_seconds);
      const found = cards.filter((course) => matches(query, (course as Row).title, (course as Row).description));
      return { ...page(found.filter((course) => !a.p_filter || a.p_filter === "all" || course.state === a.p_filter)),
        counts: { all: found.length, ongoing: found.filter((course) => course.state === "ongoing").length,
          completed: found.filter((course) => course.state === "completed").length, restricted: found.filter((course) => course.state === "restricted").length },
        resume: cards.find((course) => course.state === "ongoing" && course.target?.position_seconds) ?? null };
    }
    case "app_course": {
      const course = publishedCourses().find((row) => row.slug === a.p_slug);
      return course ? courseDetail(course, profile) : missing();
    }
    case "app_lesson": return findLesson(a.p_id, profile) ?? missing();
    case "app_progress": {
      const detail = findLesson(lessonId, profile);
      if (!detail?.can_access) return missing();
      const previous = progress[lessonId];
      const current = progress[lessonId] = {
        completed: !!a.p_complete || !!previous?.completed,
        position_seconds: Number(a.p_position_seconds ?? previous?.position_seconds ?? 0),
      };
      const after = findLesson(lessonId, profile)!;
      return { ...current, course_progress_percent: after.course.progress_percent,
        certificate_code: a.p_complete ? earned(profile).find((item) => item.id === after.course.id)?.code : undefined };
    }
    case "app_rate": {
      const stars = Number(a.p_stars), comment = a.p_comment == null ? null : str(a.p_comment).trim();
      if (profile.role !== "member") return fail("Somente alunos avaliam.");
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) return fail("Escolha de 1 a 5 estrelas.");
      if ((comment?.length ?? 0) > 2000) return fail("Comentário com até 2.000 caracteres.");
      // Sessões salvas antes das avaliações não têm a lista.
      const ratings = state.ratings ??= [];
      const found = ratings.find((row) => row.owner === profile.id && row.target === a.p_target && row.target_id === id);
      const row = found ?? { id: crypto.randomUUID(), owner: profile.id, target: a.p_target, target_id: id, comment: "", featured: false, created_at: new Date().toISOString() };
      if (!found) ratings.push(row);
      // Como no servidor, comentário nulo mantém o atual e mudar o texto tira o depoimento.
      row.featured = row.featured && (comment ?? row.comment) === row.comment;
      Object.assign(row, { stars, comment: comment ?? row.comment, updated_at: new Date().toISOString() });
      // O convite da conclusão usa a marca para não pedir de novo quem já avaliou o curso concluído.
      if (row.target === "course") row.done = publishedCourses().some((course) => course.id === id && concluded(courseDetail(course, profile).course));
      return { id: row.id, target: row.target, stars, comment: row.comment, featured: row.featured, first: !found };
    }
    case "app_my_rating": {
      const row = state.ratings?.find((item) => item.owner === profile.id && item.target === a.p_target && item.target_id === id);
      return row ? { stars: row.stars, comment: row.comment, featured: row.featured, updated_at: row.updated_at } : null;
    }
    case "app_admin_ratings": {
      const day = (iso: unknown) => new Date(str(iso)).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
      const rows = (state.ratings ?? []).flatMap((row) => {
        const lesson = row.target === "lesson" ? recordsFor("lessons").find((item) => item.id === row.target_id) : undefined;
        const courseId = lesson ? recordsFor("modules").find((item) => item.id === lesson.module_id)?.course_id : row.target === "course" ? row.target_id : undefined;
        const course = recordsFor("courses").find((item) => item.id === courseId);
        const item = lesson ?? (row.target === "event" ? recordsFor("events").find((event) => event.id === row.target_id) : course);
        // Período, ordem e data pela última edição, como no servidor.
        const updated = str(row.updated_at), created = str(row.created_at ?? updated);
        // Como a cascata do servidor: avaliação de item excluído não aparece; nem a de equipe ou aluno suspenso.
        if (!item || !countsAsMember(row.owner) || (a.p_target && row.target !== a.p_target) || (a.p_course_id && courseId !== a.p_course_id)
          || (a.p_from && day(updated) < str(a.p_from)) || (a.p_through && day(updated) > str(a.p_through))) return [];
        return [{ id: row.id, target: row.target, target_title: str(item.title), course_title: course ? str(course.title) : null,
          stars: Number(row.stars), comment: str(row.comment), featured: !!row.featured, created_at: created, updated_at: updated,
          member_name: state.profiles.find((member) => member.id === row.owner)?.full_name ?? str(row.member_name) }];
      }).sort((left, right) => right.updated_at.localeCompare(left.updated_at));
      const sum = rows.reduce((total, row) => total + row.stars, 0);
      return { ...page(rows), summary: { count: rows.length, average: rows.length ? Math.round(sum * 10 / rows.length) / 10 : null,
        distribution: [1, 2, 3, 4, 5].map((stars) => rows.filter((row) => row.stars === stars).length) } };
    }
    case "app_admin_rating_feature": {
      const row = state.ratings?.find((item) => item.id === a.p_id);
      if (!row) return fail("Avaliação indisponível.");
      if (a.p_featured && (row.target !== "course" || !row.comment)) return fail("Só comentários de curso viram depoimento.");
      if (a.p_featured && a.p_updated_at !== row.updated_at) return fail("O comentário mudou. Confira o texto novo.");
      row.featured = !!a.p_featured;
      return { id: row.id, featured: row.featured };
    }
    case "app_course_testimonials": {
      if (!publishedCourses().some((course) => course.id === a.p_course_id)) return fail("Curso indisponível.");
      return testimonials(a.p_course_id);
    }
    case "app_rating_prompt": {
      if (profile.role !== "member") return null;
      // Como no servidor, só cursos (o encontro da demonstração ainda não aconteceu): conclusão antes dos 30%,
      // sem "Pular" do marco nem da conclusão; a conclusão volta preenchida para quem avaliou antes de terminar.
      const skips = state.ratingSkips ??= [];
      for (const kind of ["course_done", "course_30"]) {
        for (const record of publishedCourses()) {
          const { course } = courseDetail(record, profile);
          const rated = state.ratings?.find((row) => row.owner === profile.id && row.target === "course" && row.target_id === course.id);
          if (!course.can_access || !ratable(course) || concluded(course) !== (kind === "course_done") || skips.includes(`${kind}:${course.id}`)
            || skips.includes(`course_done:${course.id}`) || (rated && (kind === "course_30" || rated.done))) continue;
          return { kind, target: "course", id: course.id, title: str(record.title),
            rating: rated ? { stars: rated.stars, comment: rated.comment, featured: rated.featured, updated_at: rated.updated_at } : null };
        }
      }
      return null;
    }
    case "app_rating_prompt_dismiss":
      if (profile.role !== "member") return fail("Somente alunos avaliam.");
      if (!["course_30", "course_done", "event"].includes(str(a.p_kind)) || !a.p_id) return fail("Operação não permitida.");
      (state.ratingSkips ??= []).push(`${a.p_kind}:${a.p_id}`);
      return null;
    case "app_lesson_engagement": return { saved: !!state.favorites[lessonKey], notes_count: ownedNotes().length, comments_count: comments().length };
    case "app_lesson_favorite": return { saved: state.favorites[lessonKey] = !!a.p_saved };
    case "app_lesson_notes": return page(ownedNotes());
    case "app_save_lesson_note":
      if (a.p_id && !ownedNotes().some((row) => row.id === id)) return missing();
      return saveRow(state.notes, { owner: profile.id, lesson_id: lessonId, body: a.p_body, position_seconds: a.p_position_seconds, updated_at: new Date().toISOString() }, id);
    case "app_delete_lesson_note":
      state.notes = state.notes.filter((row) => !ownedNotes().includes(row) || row.id !== id);
      return { id };
    case "app_lesson_comments": return page(comments());
    case "app_save_lesson_comment": {
      const status = "pending";
      return { ...saveRow(state.lessonComments, { owner: profile.id, lesson_id: lessonId, author_name: profile.full_name,
        body: a.p_body, parent_id: a.p_parent_id, is_instructor: admin, status, created_at: new Date().toISOString() }, id), status };
    }
    case "app_moderate_lesson_comment": {
      const row = state.lessonComments.find((item) => item.id === id);
      if (!row) return missing();
      return { id, status: row.status = moderationStatus[str(a.p_decision)] ?? row.status };
    }
    case "app_lesson_presentation":
      return { presentation: state.presentations[lessonId] ?? null, checked_ids: state.checklists[lessonKey] ?? [] };
    case "app_admin_save_lesson_presentation":
      state.presentations[lessonId] = a.p_presentation;
      return { lesson_id: lessonId };
    case "app_lesson_checklist_item": {
      const item = str(a.p_item_id);
      const checked = !!a.p_checked;
      state.checklists[lessonKey] = [...new Set([...(state.checklists[lessonKey] ?? []).filter((id) => id !== item), ...(checked ? [item] : [])])];
      return { checked };
    }
    case "app_materials": {
      const folder = state.records.material_folders.find((row) => row.id === a.p_folder_id);
      if (a.p_folder_id && !folder) return missing();
      return {
        ...page(state.records.materials.filter((row) => (row.folder_id ?? null) === (a.p_folder_id ?? null) && matches(query, row.name))),
        folders: state.records.material_folders.filter((row) => (row.parent_id ?? null) === (a.p_folder_id ?? null)),
        current_folder: folder ?? null,
      };
    }
    case "app_certificates": return { items: earned(profile), courses: publishedCourses().map((row) => courseDetail(row, profile).course).filter((course) => course.certificate_enabled) };
    case "app_issue_certificate": return { certificate_code: earned(profile).find((item) => item.id === a.p_course_id)?.code, reason: "Conclua todas as aulas obrigatórias." };
    case "app_member_search": return page(publishedCourses().flatMap((record) => {
      const { course, modules } = courseDetail(record, profile);
      const root = `/app/cursos/${record.slug}`;
      return [
        { title: record.title, kind: "course", path: root },
        ...modules.flatMap((module) => module.sections.flatMap((section) => section.lessons.filter((lesson) => lesson.can_access)
          .map((lesson) => ({ title: (lesson as Row).title, kind: "lesson", path: `${root}/${(module as Row).slug}/~${lesson.id}` })))),
      ].filter((item) => course.can_access && query.length >= 2 && matches(query, item.title));
    }));
    case "app_feed": {
      const visible = state.posts.filter((post) => (admin || post.status === "approved" || post.author_id === profile.id) &&
        (!a.p_space_id || post.space_id === a.p_space_id) && matches(query, post.title, post.body));
      return { ...page(visible.map((post) => ({ ...post, can_edit: post.author_id === profile.id, can_archive: post.author_id === profile.id }))), spaces };
    }
    case "app_post": {
      const post = state.posts.find((item) => item.id === id);
      if (!post || (!admin && post.status !== "approved" && post.author_id !== profile.id)) return missing();
      return { post: { ...post, can_edit: post.author_id === profile.id, can_archive: post.author_id === profile.id },
        replies: state.replies.filter((reply) => reply.post_id === id && (admin || reply.status === "approved" || reply.author_id === profile.id)),
        can_moderate: admin };
    }
    case "app_save_post": {
      const existing = state.posts.find((post) => post.id === id && post.author_id === profile.id);
      if (a.p_id && !existing) return missing();
      const record: Post = { id, space_id: str(a.p_space_id), author_name: profile.full_name, author_id: profile.id,
        author_role: profile.role, plan_name: profile.plan_name, title: str(a.p_title), body: str(a.p_body),
        status: "pending", created_at: new Date().toISOString(), vote_count: existing?.vote_count ?? 0,
        voted: false, reply_count: existing?.reply_count ?? 0, can_edit: true };
      if (existing) Object.assign(existing, record);
      else state.posts.unshift(record);
      return { id, status: record.status };
    }
    case "app_reply": {
      const status = "pending";
      return { ...saveRow(state.replies, { post_id: a.p_post_id, body: a.p_body, status, author_name: profile.full_name,
        author_id: profile.id, author_role: profile.role, created_at: new Date().toISOString(), vote_count: 0, voted: false }, id), status };
    }
    case "app_vote": {
      const post = state.posts.find((item) => item.id === a.p_target_id);
      if (!post) return missing();
      post.voted = !post.voted;
      post.vote_count += post.voted ? 1 : -1;
      return { voted: post.voted, vote_count: post.vote_count };
    }
    case "app_moderate": {
      const rows = a.p_target_type === "reply" ? state.replies : state.posts;
      const row = rows.find((item) => item.id === a.p_target_id);
      if (!row) return missing();
      return { id: row.id, status: row.status = moderationStatus[str(a.p_decision)] ?? row.status };
    }
    case "app_archive_post": {
      const post = state.posts.find((item) => item.id === id && item.author_id === profile.id);
      if (!post) return missing();
      return { id, status: post.status = a.p_archived ? "archived" : "pending", archived: !!a.p_archived };
    }
    case "app_tickets": return page(state.tickets);
    case "app_ticket": return state.tickets.find((ticket) => ticket.id === id) ?? missing();
    case "app_create_ticket": {
      const ticket: Ticket = { id, subject: str(a.p_subject), priority: str(a.p_priority), status: "open", created_at: new Date().toISOString(),
        messages: [{ id: crypto.randomUUID(), author_id: profile.id, author_name: profile.full_name, body: str(a.p_body), created_at: new Date().toISOString(), attachments: [] }] };
      state.tickets.unshift(ticket);
      return { id };
    }
    case "app_ticket_reply": {
      const ticket = state.tickets.find((item) => item.id === id);
      if (!ticket) return missing();
      if (a.p_body) ticket.messages.push({ id: crypto.randomUUID(), author_id: profile.id, author_name: profile.full_name, body: str(a.p_body), created_at: new Date().toISOString(), attachments: [] });
      if (a.p_status) ticket.status = str(a.p_status);
      return { id, status: ticket.status };
    }
    case "app_admin_commercial": {
      const entity = str(a.p_entity);
      const rows = recordsFor(entity).filter((row) => {
        if (entity === "profiles") {
          return matches(query, row.full_name, row.email, JSON.stringify(row.company)) &&
            (!a.p_role || (a.p_role === "staff" ? row.role !== "member" : row.role === a.p_role)) &&
            (!a.p_status || Boolean(row.suspended) === (a.p_status === "suspended")) &&
            (!a.p_plan || (a.p_plan === "none" ? !row.plan_name : a.p_plan === plans[0].id && row.plan_name));
        }
        if (entity === "plans") return matches(query, row.name);
        const amount = Number(query.replace(/^R\$\s*/i, "").replaceAll(".", "").replace(",", ".")) * 100;
        return (!a.p_status || row.status === a.p_status) &&
          (matches(query, row.id) || Math.round(amount) === row.amount_cents);
      });
      const paid = rows.filter((item) => item.status === "paid");
      const metrics = entity === "profiles" ? {
        active: rows.filter((item) => !item.suspended).length, suspended: rows.filter((item) => item.suspended).length,
        with_plan: rows.filter((item) => item.plan_name).length,
      } : entity === "plans" ? {
        active: rows.filter((item) => item.active).length, inactive: rows.filter((item) => !item.active).length,
      } : {
        paid: paid.length, pending: rows.filter((item) => item.status === "pending").length,
        revenue_cents: paid.reduce((total, item) => total + Number(item.amount_cents), 0),
      };
      return { ...page(rows), metrics, ...(entity === "profiles" ? { plans: recordsFor("plans") } : {}) };
    }
    case "app_admin_ticket_queue": {
      const base = state.tickets.filter((row) => matches(query, row.subject) && (!a.p_priority || row.priority === a.p_priority));
      return { ...page(base.filter((row) => !a.p_status || row.status === a.p_status)),
        counts: countByStatus(base), first_response_seconds: null };
    }
    case "app_admin_moderation_queue": {
      const base = recordsFor(str(a.p_entity)).filter((row) => matches(query, row.title, row.body, row.author_name));
      return { ...page(base.filter((row) => !a.p_status || row.status === a.p_status)),
        pending: base.filter((row) => row.status === "pending").length };
    }
    case "app_admin_lesson_comment_queue":
      return page(state.lessonComments.filter((row) => row.status === "pending").flatMap((row) => {
        const target = findLesson(row.lesson_id, profile);
        return target ? [{ ...row, course_title: (target.course as Row).title, course_slug: (target.course as Row).slug, lesson_title: (target.lesson as Row).title, can_open_lesson: target.lesson.can_access }] : [];
      }));
    case "app_admin_lesson_context": {
      const target = findLesson(lessonId, profile);
      return target && target.course.id === a.p_course_id
        ? { course_title: (target.course as Row).title, module_title: (target.module as Row).title, lesson_title: (target.lesson as Row).title }
        : missing();
    }
    case "app_admin_log_csv_export": {
      const events = state.records.audit_events ??= [];
      const reason = Object.fromEntries(Object.entries({
        busca_preenchida: a.p_search_filled === true, papel: a.p_role, plano: a.p_plan, situacao: a.p_status,
      }).filter(([, value]) => value != null));
      saveRow(events, {
        actor_id: profile.id, actor_name: profile.full_name, action_label: "Exportação CSV",
        target_label: a.p_entity === "profiles" ? "Membros" : "Pedidos",
        created_at: new Date().toISOString(), reason: JSON.stringify(reason),
      }, id);
      return null;
    }
    case "app_admin_audit": return page(recordsFor("audit_events").filter((row) =>
      matches(query, row.actor_name, row.action_label, row.target_label, row.target_name, row.reason)));
    case "app_admin_list": return page(recordsFor(str(a.p_entity)).filter((row) =>
      matches(query, ...Object.values(row)) && (!a.p_status || !("status" in row) || row.status === a.p_status)));
    case "app_admin_save": {
      const entity = str(a.p_entity);
      if (!["courses", "modules", "sections", "lessons", "material_folders", "materials", "plans", "spaces"].includes(entity))
        return fail("Esta alteração exige uma instalação do Icarus.", 501);
      return saveRow(state.records[entity] ??= [], a.p_data as Args, id);
    }
    case "app_admin_unlink_material": {
      const row = state.records.materials.find((item) => item.id === a.p_material_id);
      const links = Array.isArray(row?.lesson_ids) ? row.lesson_ids.map(String) : [];
      if (!row || !links.includes(lessonId)) return fail("Registro indisponível.");
      const rest = links.filter((item) => item !== lessonId);
      row.lesson_ids = rest;
      // Sem nenhuma aula, o material volta para rascunho, como no servidor.
      if (!rest.length && row.status !== "archived") row.status = "draft";
      return { id: row.id, status: row.status ?? "published" };
    }
    case "app_admin_archive": {
      const row = recordsFor(str(a.p_entity)).find((item) => item.id === id);
      if (!row) return fail("Registro indisponível.");
      // Como no servidor, sem senha: arquivar guarda o estado anterior e restaurar volta a ele.
      if (a.p_archived === true && row.status !== "archived") Object.assign(row, { previous_status: row.status, status: "archived" });
      if (a.p_archived === false && row.status === "archived") row.status = row.previous_status ?? "draft";
      return { id, archived: a.p_archived === true };
    }
    case "app_admin_delete_preview": {
      const scope = deleteScope(str(a.p_entity), id);
      if (scope instanceof Response) return scope;
      return {
        // Como no banco: a seção automática sai com o módulo, mas não entra no resumo.
        sections: recordsFor("sections").filter((row) => scope.sections.includes(row.id) && !row.is_default).length,
        lessons: scope.lessons.length, materials: scope.materials.length,
        folders: scope.folders.filter((folder) => folder !== id).length,
        students: Object.values(state.progress).filter((rows) => scope.lessons.some((lesson) => lesson in rows)).length,
        comments: state.lessonComments.filter((row) => scope.lessons.includes(str(row.lesson_id))).length,
        ratings: (state.ratings ?? []).filter((row) => row.target === "lesson" && scope.lessons.includes(str(row.target_id))).length,
        linked_materials: recordsFor("materials").filter((row) => scope.materials.includes(row.id) && lessonLinks(row).length).length,
        orphaned_materials: scope.orphans,
      };
    }
    case "app_admin_default_section": {
      const module = state.records.modules.find((row) => row.id === a.p_module_id);
      if (!module) return missing();
      const existing = state.records.sections.find((row) => row.module_id === module.id && row.is_default);
      return existing?.id ?? saveRow(state.records.sections, { module_id: module.id, title: "Aulas do módulo",
        status: "published", order_index: -1, is_bonus: false, is_default: true }, crypto.randomUUID()).id;
    }
    case "app_admin_course_cover_focus": {
      const course = state.records.courses.find((row) => row.id === id);
      if (!course) return missing();
      course.cover_focus = a.p_focus;
      return { id, cover_focus: a.p_focus };
    }
    case "app_admin_member_detail": {
      const member = state.profiles.find((row) => row.id === id);
      return member ? { profile: member, orders: page(), subscriptions: page(), tickets: page(state.tickets),
        courses: page(publishedCourses().map((course) => courseDetail(course, member).course)) } : missing();
    }
    case "app_admin_dashboard": return dashboard(a);
    case "app_admin_analytics_courses": return page(publishedCourses().filter((course) => matches(query, course.title)));
    case "app_admin_course_analytics": {
      const course = publishedCourses().find((row) => row.id === a.p_course_id);
      const detail = course && courseDetail(course, profile);
      return { started: 32, module_title: "Primeiros passos", module_completed: 18, course_completed: 12,
        lessons: page(detail?.lessons.map((lesson) => ({ ...lesson, module_title: "Primeiros passos", registered: 32, completed: 18 }))) };
    }
    case "app_admin_set_module":
      // Sessões salvas antes da 2.5.0 não têm o campo; ausente conta como ligado.
      (state.installation.modules ??= {})[str(a.p_key)] = a.p_enabled === true;
      return state.installation.modules;
    case "app_admin_certificate_defaults": return model();
    case "app_admin_save_certificate_defaults": {
      const name = str(a.p_signer_name).trim(), title = str(a.p_signer_title).trim();
      if (name.length < 3 || name.length > 160 || title.length < 2 || title.length > 160)
        return fail("Informe o nome do responsável, com 3 a 160 caracteres, e o cargo, com 2 a 160.");
      return Object.assign(model(), { signer_name: name, signer_title: title });
    }
    case "app_admin_save_installation_name":
      state.installation.name = str(a.p_name);
      return { name: state.installation.name, revision: ++state.installation.name_revision, saved: true };
    case "app_admin_save_brand_color": {
      const color = str(a.p_color).trim().toLowerCase();
      if (!/^#[0-9a-f]{6}$/.test(color)) return fail("Use uma cor no formato #RRGGBB.");
      if (whiteContrast(color) < 4.5) return fail("Escolha uma cor mais escura. O texto branco precisa de contraste de pelo menos 4,5:1.");
      state.installation.brand_color = color;
      return { brand_color: color };
    }
    case "app_admin_save_portal": {
      // Nulo mantém o valor, como no servidor; os limites contam pontos de código.
      const installation = state.installation;
      const title = a.p_title == null ? null : str(a.p_title).trim(), subtitle = a.p_subtitle == null ? null : str(a.p_subtitle).trim();
      if (title !== null && (!title || [...title].length > 80)) return fail("Informe o título do topo, com até 80 caracteres.");
      if (subtitle !== null && [...subtitle].length > 200) return fail("A frase do topo tem até 200 caracteres.");
      if (typeof a.p_enabled === "boolean") installation.portal_enabled = a.p_enabled;
      if (title !== null) installation.portal_title = title;
      if (subtitle !== null) installation.portal_subtitle = subtitle;
      return { enabled: installation.portal_enabled ?? false, title: installation.portal_title ?? "Cursos", subtitle: installation.portal_subtitle ?? "" };
    }
    // Como app_private.module_open: o admin é a equipe da Prateleira e lê com o módulo desligado.
    case "app_shelf": return shelfOn() || admin ? shelfJson() : fail("Este recurso está desativado nesta plataforma.");
    case "app_admin_shelf": return shelfJson(true);
    case "app_admin_save_shelf": {
      const name = typeof a.p_name === "string" ? trimShelfText(a.p_name) : "", intro = typeof a.p_intro === "string" ? trimShelfText(a.p_intro) : null;
      if (!name || points(name) > 40) return fail("Informe o nome da página, com até 40 caracteres.");
      if (intro === null || points(intro) > 200) return fail("A frase de apresentação tem até 200 caracteres.");
      Object.assign(state.installation, { shelf_name: name, shelf_intro: intro });
      return { name, intro };
    }
    case "app_admin_save_shelf_category": {
      const { categories } = shelf(), name = typeof a.p_name === "string" ? trimShelfText(a.p_name) : "";
      if (!name || points(name) > 40) return fail("Informe o nome da categoria, com até 40 caracteres.");
      const current = categories.find((category) => category.id === a.p_id);
      if (a.p_id == null && categories.length >= 50) return fail("O limite é de 50 categorias.");
      if (a.p_id != null && !current) return fail("Categoria indisponível.");
      if (categories.some((category) => category !== current && category.name.toLowerCase() === name.toLowerCase())) return fail("Já existe uma categoria com esse nome.");
      const row = current ?? { id: crypto.randomUUID(), name };
      if (!current) categories.push(row);
      row.name = name;
      return { id: row.id, name };
    }
    case "app_admin_delete_shelf_category": {
      const data = shelf(), index = data.categories.findIndex((category) => category.id === a.p_id);
      if (index < 0) return fail("Categoria indisponível.");
      if (data.items.some((item) => item.category_id === a.p_id)) return fail("Esta categoria tem itens. Mude esses itens de categoria antes de excluir.");
      data.categories.splice(index, 1);
      return null;
    }
    case "app_admin_save_shelf_item": return saveShelfItem(a);
    case "app_admin_delete_shelf_item": {
      const { items } = shelf(), index = items.findIndex((item) => item.id === a.p_id);
      if (index < 0) return fail("Item indisponível.");
      items.splice(index, 1);
      return null;
    }
    case "app_admin_reorder_shelf": {
      const { items } = shelf(), ids = Array.isArray(a.p_ids) ? a.p_ids.map(str) : null;
      if (!ids || ids.length !== items.length || new Set(ids).size !== ids.length || ids.some((value) => !items.some((item) => item.id === value)))
        return fail("A lista de itens mudou. Recarregue a página e tente de novo.");
      items.sort((left, right) => ids.indexOf(left.id) - ids.indexOf(right.id));
      return null;
    }
    case "app_admin_catalog_launch": return state.records.announcements?.find((row) => row.id === a.p_id) ?? null;
    case "app_admin_save_catalog_launch":
      return saveRow(state.records.announcements ??= [], { title: a.p_title, summary: a.p_summary, planned_on: a.p_planned_on, enabled: a.p_enabled }, id);
    case "app_catalog_launches":
      return a.p_course_slug ? [] : [{ key: demoId(84), title: "Facilitação de oficinas online",
        summary: "Aprenda a planejar um encontro com exercícios em pequenos grupos.",
        planned_on: futureDay.slice(0, 10), subscribed: state.launches.includes(profile.id) }];
    case "app_subscribe_catalog_launch":
      if (!state.launches.includes(profile.id)) state.launches.push(profile.id);
      return { subscribed: true };
    case "app_notifications": {
      const read = state.alertsRead.includes(profile.id);
      return { ...page([{ id: demoId(83), event_key: "catalog_launch", title: "Você já pode explorar os cursos",
        subtitle: "Veja o catálogo e retome a primeira aula.", action_path: "/app/cursos",
        created_at: date, read_at: read ? date : null }]), unread_count: read ? 0 : 1 };
    }
    case "app_notifications_read":
      if (!state.alertsRead.includes(profile.id)) state.alertsRead.push(profile.id);
      return { unread_count: 0 };
    case "app_notification_preferences": return { items: [] };
    case "app_live_events": {
      const items = a.p_recordings ? [] : state.records.events.filter((item) => item.status === "published")
        .map(({ id, title, guest, starts_at, access_mode, plan_ids, description, duration_minutes }) => {
          const preview = { id, title, guest, starts_at };
          const allowed = admin || access_mode !== "plans" || (Array.isArray(plan_ids) && plan_ids.includes(profile.current_plan_id));
          return allowed ? { ...preview, can_access: true, description, duration_minutes, can_rsvp: true,
            confirmed: state.eventRsvps.includes(`${profile.id}:${id}`) } : { ...preview, can_access: false };
        });
      return { items, has_more: false };
    }
    case "app_live_event_rsvp": {
      const signup = `${profile.id}:${id}`;
      state.eventRsvps = state.eventRsvps.filter((actor) => actor !== signup);
      if (a.p_confirmed) state.eventRsvps.push(signup);
      return !!a.p_confirmed;
    }
    case "app_live_event_link": return fail("A sala ao vivo é ilustrativa nesta demonstração.");
    case "app_admin_live_events": return { ...page(state.records.events), plans };
    case "app_admin_live_event_rsvps":
      return page(state.profiles.filter((actor) => state.eventRsvps.includes(`${actor.id}:${id}`)).map((actor) => ({ id: actor.id, full_name: actor.full_name, created_at: date })));
    case "app_admin_save_live_event":
      return saveRow(state.records.events ??= [], {
        title: a.p_title, guest: a.p_guest, starts_at: a.p_starts_at, description: a.p_description,
        duration_minutes: a.p_duration_minutes, status: a.p_status, access_mode: a.p_access_mode, plan_ids: a.p_plan_ids,
        revision: Number(a.p_revision ?? 0) + 1, meeting_url: "", recording_url: null,
      }, id);
    case "app_podcasts": {
      const episodes = recordsFor("podcast_episodes").filter((row) => a.p_admin || row.status === "published");
      return { ...page(episodes.filter((row) => matches(query, row.title))), featured_id: episodes.find((row) => row.is_featured)?.id ?? null };
    }
    case "app_podcast": return recordsFor("podcast_episodes").find((row) => row.id === id && (a.p_admin || row.status === "published")) ?? missing();
    case "app_admin_save_podcast": {
      const episodes = state.records.podcast_episodes ??= [];
      if (a.p_is_featured) for (const row of episodes) row.is_featured = false;
      return saveRow(episodes, {
        youtube_id: a.p_youtube_id, kind: a.p_kind, title: a.p_title, description: a.p_description,
        published_at: a.p_published_at, status: a.p_status, is_featured: a.p_is_featured,
        chapters: a.p_chapters, spotify_url: a.p_spotify_url, watched: false,
      }, id);
    }
    case "app_admin_archive_podcast": {
      const item = recordsFor("podcast_episodes").find((row) => row.id === id);
      if (!item) return missing();
      if (a.p_archived || item.status === "archived") {
        item.status = a.p_archived ? "archived" : "draft";
        item.is_featured = false;
      }
      return { id, status: item.status };
    }
    case "app_ranking": {
      const items = [32, 24, 18].map((points, index) => ({ position: index + 1, points, tied: false, is_self: !admin && index === 1 }));
      return { ...page(items), starts_at: date, ends_at: futureDay, time_zone: "America/Sao_Paulo", prizes: null,
        rules: { post: 5, reply: 3, like: 1, lesson: 8, certificate: 15, rating_lesson: 2, rating_event: 3, rating_course: 10 }, podium: items,
        own: admin ? { status: "excluded" } : { ...items[1], status: "ranked" } };
    }
    case "app_help_feedback": return { ok: true };
    case "app_submit_feedback": return saveRow(state.feedbacks, { kind: a.p_kind, status: "new", body: a.p_body,
      excerpt: str(a.p_body).slice(0, 160), author_name: profile.full_name, created_at: new Date().toISOString(), revision: 0, has_screenshot: false }, id);
    case "app_admin_feedbacks": {
      const base = state.feedbacks.filter((row) => !a.p_kind || row.kind === a.p_kind);
      return { ...page(base.filter((row) => !a.p_status || row.status === a.p_status)), counts: countByStatus(base) };
    }
    case "app_admin_feedback": return state.feedbacks.find((item) => item.id === id) ?? missing();
    case "app_admin_feedback_status": {
      const item = state.feedbacks.find((row) => row.id === id);
      if (!item) return missing();
      return { id, status: item.status = a.p_status, revision: item.revision = Number(item.revision) + 1 };
    }
    case "app_report": return saveRow(state.records.reports ??= [], {
      target_id: a.p_target_id, target_type: a.p_target_type, reason: a.p_reason, status: "pending", created_at: date,
    }, id);
    case "app_export_data": return { profile, progress, notes: state.notes.filter((item) => item.owner === profile.id) };
    default: return fail("Esta operação exige uma instalação do Icarus.", 501);
  }
}

const accessKeys = ["layout", "flipped", "title", "description", "text_color", "background", "background_path", "logo_path"];
// Como a Edge upload com kind=access-screen e app_access_screen_commit, sem arquivos: a demonstração não guarda imagens.
function saveAccessScreen(form: FormData, profile: Profile) {
  if (profile.role !== "admin") return fail("Você não tem permissão para esta ação.", 403, "42501");
  if (form.has("logo") || form.has("background")) return fail("Esta operação exige uma instalação do Icarus.", 501);
  let raw: unknown = null;
  try { raw = JSON.parse(str(form.get("settings"))); } catch { /* Recusado abaixo. */ }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail("Personalização da tela de acesso inválida.");
  const s = raw as Record<string, unknown>;
  // Chaves e tipos do JSON cru antes de tipar, na ordem do banco.
  if (Object.keys(s).some((key) => !accessKeys.includes(key))) return fail("Campos não permitidos.");
  if (accessKeys.some((key) => !(key in s)) || typeof s.flipped !== "boolean" || typeof s.title !== "string" || typeof s.description !== "string"
    || [s.background_path, s.logo_path].some((path) => path !== null && typeof path !== "string")) return fail("Personalização da tela de acesso inválida.");
  const screen = s as AccessScreen, current = state.installation.access_screen ?? accessScreenModel();
  const problem = accessScreenProblem(screen);
  if (problem) return fail(problem);
  const background_path = screen.background === "image" ? screen.background_path : null;
  if ((background_path !== null && background_path !== current.background_path) || (screen.logo_path !== null && screen.logo_path !== current.logo_path))
    return fail("Imagem indisponível. Envie o arquivo novamente.");
  state.installation.access_screen = { layout: screen.layout, flipped: screen.flipped, title: trimAccessText(screen.title), description: trimAccessText(screen.description),
    text_color: screen.text_color, background: screen.background, background_path, logo_path: screen.logo_path, logo_ratio: screen.logo_path === null ? null : current.logo_ratio };
  store();
  return Response.json({ access_screen: state.installation.access_screen });
}

export const transport: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  if (request.signal.aborted) throw new DOMException("Cancelado", "AbortError");
  const endpoint = new URL(request.url);
  if (endpoint.origin !== url) return fail("Destinos externos estão indisponíveis na demonstração.", 403);
  const path = endpoint.pathname;
  if (path === "/auth/v1/logout") return new Response(null, { status: 204 });
  const session = request.headers.get("authorization")?.split(" ")[1]?.split(".")[1];
  let sub: string | undefined;
  try { sub = session && JSON.parse(atob(session.replaceAll("-", "+").replaceAll("_", "/"))).sub; } catch { /* Sem sessão. */ }
  const profile = state.profiles.find((item) => item.id === sub);
  const a: Args = request.headers.get("content-type")?.includes("application/json") ? await request.json() : {};
  if (path === "/auth/v1/token") {
    const account = demoAccounts.findIndex((item) => item.email === a.email && item.password === a.password);
    const actor = account >= 0 ? state.profiles[account] : state.profiles.find((item) => item.id === a.refresh_token);
    if (!actor) return fail("Invalid login credentials", 400, "invalid_credentials");
    return Response.json(token(actor));
  }
  if (path === "/auth/v1/user" && request.method === "GET" && profile) return Response.json(user(profile));
  if (path === "/rest/v1/rpc/app_public_context")
    return Response.json({ name: state.installation.name, modules: state.installation.modules ?? {}, plans: planList(false, a.p_plan), legal_versions: legalVersions, legal_ready: true, registration_enabled: false,
      brand_color: state.installation.brand_color ?? "#000000", portal_enabled: state.installation.portal_enabled ?? false,
      access_screen: state.installation.access_screen ?? accessScreenModel(), shelf_name: shelfOn() ? state.installation.shelf_name ?? "Prateleira" : null });
  if (path === "/rest/v1/rpc/app_certificate") {
    const item = state.profiles.flatMap(earned).find((certificate) => certificate.code === a.p_code);
    return item ? Response.json(item) : fail("Certificado não encontrado.");
  }
  if (path.startsWith("/rest/v1/rpc/app_portal_")) {
    const result = portal(path.split("/").at(-1)!, a);
    return result instanceof Response ? result : Response.json(result);
  }
  if (path === "/functions/v1/capabilities") {
    const services = { storage: true, email: "local", mode: "local" };
    if (a.action === undefined) return Response.json({ asaas: false, bunny: false, bunny_search: false, storage: true });
    if (a.action === "integration-status" && profile?.role === "admin") {
      return Response.json({ ...services, demo: true, configured: false, can_write: false, test_ready: false, fields: {} });
    }
    if (a.action === "bunny-videos" && (profile?.role === "admin" || profile?.role === "instructor")) {
      const items = [
        { id: demoId(901), title: "DEMONSTRAÇÃO Boas-vindas", length: 95, ready: true },
        { id: demoId(902), title: "DEMONSTRAÇÃO Módulo 1", length: 754, ready: true },
        { id: demoId(903), title: "DEMONSTRAÇÃO Em processamento", length: 0, ready: false },
      ].filter((video) => matches(str(a.query), video.title));
      return Response.json({ items, total: items.length, page: 1 });
    }
    return fail("A configuração exige uma instalação do Icarus.", 403);
  }
  // Prévia do portal sem conta, com as recusas de app_portal_lesson, as mesmas que a Edge media devolve.
  if (path === "/functions/v1/media" && a.kind === "preview") {
    const refused = portal("app_portal_lesson", { p_id: a.id });
    return refused instanceof Response ? refused : Response.json(await lessonMedia(recordsFor("lessons").find((row) => row.id === a.id)?.video_id));
  }
  // A demonstração não consulta o GitHub: a rodada da Prateleira, do membro ou do visitante, não atualiza nada.
  if (path === "/functions/v1/shelf") return Response.json({ updated: 0 });
  if (!profile) return fail("Entre com uma conta da demonstração.", 401, "PGRST301");
  if (path === "/functions/v1/media") {
    const lesson = a.kind === "lesson" && findLesson(a.id, profile);
    const file = a.kind === "material" && a.id === material.id;
    if (lesson && !lesson.can_access) return fail("Aula indisponível.", 403);
    if (lesson) return Response.json(await lessonMedia((lesson.lesson as Row | undefined)?.video_id));
    if (file) return Response.json({ url: attachment ??= URL.createObjectURL(new Blob([roteiro], { type: "text/plain" })), expires_at: expires(), provider: "storage" });
    const covered = a.kind === "course-cover" && state.records.courses.find((row) => row.id === a.id && row.cover_url);
    if (covered) return Response.json({ url: cover ??= URL.createObjectURL(new Blob([coverArt], { type: "image/svg+xml" })),
      expires_at: expires(), provider: "storage", focus: covered.cover_focus ?? "50% 50%" });
    return fail("Arquivo indisponível nesta demonstração.", 404);
  }
  if (path === "/functions/v1/upload" && request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const form = await request.formData();
    if (form.get("kind") === "access-screen") return saveAccessScreen(form, profile);
  }
  // A demo não fala com o Gravatar: a imagem padrão gerada continua no lugar.
  if (path === "/functions/v1/upload" && a.action === "gravatar") return Response.json({ avatar: false });
  if (path === "/functions/v1/upload" && a.action === "delete") {
    if (profile.role !== "admin") return fail("Você não tem permissão para esta ação.", 403, "42501");
    const scope = deleteScope(str(a.entity), str(a.id));
    if (scope instanceof Response) return scope;
    const gone = new Set([str(a.id), ...scope.sections, ...scope.lessons, ...scope.folders, ...scope.materials]);
    for (const entity of deletable) state.records[entity] = recordsFor(entity).filter((row) => !gone.has(row.id));
    for (const row of recordsFor("materials")) {
      const links = lessonLinks(row), rest = links.filter((lesson) => !gone.has(lesson));
      if (rest.length === links.length) continue;
      row.lesson_ids = rest;
      // Como no servidor: sem nenhuma aula, o material volta para rascunho.
      if (!rest.length && row.status !== "archived") row.status = "draft";
    }
    store();
    return Response.json({ deleted: true, files_removed: 0 });
  }
  if (!path.startsWith("/rest/v1/rpc/") || request.method !== "POST") return fail("Esta operação exige uma instalação do Icarus.", 501);
  const result = call(path.split("/").at(-1)!, a, profile);
  if (result instanceof Response) return result;
  store();
  return Response.json(result);
};
