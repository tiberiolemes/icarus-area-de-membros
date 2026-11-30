import { courseDuration, lessonCount, ratingText } from "./share.ts";

// Os DTOs das RPCs do portal (202611290008_portal_public.sql) e o trecho de app_public_context que a página usa.
export type PortalContext = { name: string; registration_enabled?: boolean; brand_color?: string; logo_light?: string | null; logo_dark?: string | null };
type Rating = { average: number; count: number } | null;
export type PortalCard = { slug: string; title: string; summary: string; cover_id: string | null; cover_focus: string; module_count: number; lesson_count: number; duration_seconds: number; rating: Rating };
export type PortalCatalog = { title: string; subtitle: string; items: PortalCard[]; total: number; page: number; page_size: number };
type Plan = { slug: string; name: string; price_cents: number; access_months: number };
type Lesson = { id: string; title: string; duration_seconds: number; preview: boolean };
export type PortalCourse = {
  course: PortalCard & { description: string; access_mode: string; unlock_plans: Plan[] };
  modules: { slug: string; title: string; sections: { title: string; is_default: boolean; lessons: Lesson[] }[] }[];
  testimonials: { stars: number; comment: string; name: string }[];
};
export type PortalLesson = { lesson: { id: string; title: string; body: string; type: string; has_media: boolean }; course: { slug: string; title: string }; module: { slug: string; title: string } };
export type PortalSitemap = { courses: { slug: string; previews: { module_slug: string; id: string }[] }[] };
export type CatalogArgs = { p_query: string; p_page: number; p_sort: string };
export type PortalPage = { status: number; title: string; description: string; canonical: string; site: string; image: { url: string; alt: string }; jsonLd: object; body: string; queries: [unknown[], unknown][]; index: boolean };

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (value: string) => String(value ?? "").replace(/[&<>"']/g, (c) => entities[c]);
/** JSON dentro de <script>: sem `<`, o texto não fecha a tag nem abre comentário. */
export const jsonScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
const decoded: Record<string, string> = { "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" };
/** Parágrafos em texto puro do HTML rico: um por bloco, tags fora e as entidades de app_private.plain_text decodificadas uma vez só. */
export function plainParagraphs(html: string) {
  return String(html ?? "").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ").split(/<\/(?:p|h[1-6]|li|blockquote|pre|div)\s*>|<br\s*\/?>/i)
    .map((part) => part.replace(/<[^>]*>/g, " ").replace(/&(?:nbsp|lt|gt|quot|#39|amp);/g, (e) => decoded[e]).replace(/\s+/g, " ").trim())
    .filter(Boolean);
}
const cut = (text: string, max = 160) => [...text].length > max ? [...text].slice(0, max - 1).join("").trimEnd() + "…" : text;
const enc = encodeURIComponent;
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const minutes = (seconds: number) => `${Math.ceil(seconds / 60)} min`;
const coursePath = (slug: string) => `/cursos/${enc(slug)}`;
const lessonPath = (course: string, module: string, id: string) => `/cursos/${enc(course)}/${enc(module)}/~${enc(id)}`;
const entrar = (back: string) => `/entrar?returnTo=${enc(back)}`;
const cadastro = (back: string) => `/cadastro?returnTo=${enc(back)}`;
const paragraphs = (html: string) => {
  const items = plainParagraphs(html);
  return items.length ? `<div class="portal-description">${items.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>` : "";
};
/** "Criar conta" só com o cadastro aberto; sem ele, "Entrar". */
const signup = (ctx: PortalContext, back: string, css = "button primary") =>
  ctx.registration_enabled ? `<a class="${css}" href="${cadastro(back)}">Criar conta</a>` : `<a class="${css}" href="${entrar(back)}">Entrar</a>`;

function frame(ctx: PortalContext, back: string, logoUrl: string | null, main: string) {
  const name = escapeHtml(ctx.name);
  const brand = logoUrl ? `<img class="brand-custom" src="${escapeHtml(logoUrl)}" alt="${name}"/>`
    : ctx.name === "Icarus" ? '<img src="/brand/icarus-horizontal-preto.svg" alt="Icarus" width="244" height="64"/>'
    : `<strong class="installation-name">${name}</strong>`;
  return `<header class="public-top portal-top"><a class="portal-brand" href="/">${brand}</a><nav class="portal-actions" aria-label="Acesso"><a class="button" href="${entrar(back)}">Entrar</a>${ctx.registration_enabled ? `<a class="button primary" href="${cadastro(back)}">Criar conta</a>` : ""}</nav></header>`
    + `<main id="main" class="public-main portal-main">${main}</main><footer><a href="/termos">Termos de uso</a><a href="/privacidade">Privacidade</a></footer>`;
}
function cover(card: PortalCard) {
  const focus = /^\d{1,3}% \d{1,3}%$/.test(card.cover_focus) ? card.cover_focus : "50% 50%";
  return card.cover_id ? `<img class="portal-cover" src="/portal-arquivos/capa/${enc(card.slug)}/${enc(card.cover_id)}" alt="" style="object-position:${focus}"/>`
    : `<span class="portal-cover portal-cover-type" aria-hidden="true"><span>${escapeHtml(card.title)}</span></span>`;
}
function rating(value: Rating) {
  if (!value) return "";
  const text = ratingText(value);
  return `<p class="portal-rating"><span aria-hidden="true">★ ${escapeHtml(text.visible)}</span><span class="sr-only">${escapeHtml(text.spoken)}</span></p>`;
}
const meta = (card: PortalCard) => `<p class="portal-meta">${card.module_count} ${card.module_count === 1 ? "módulo" : "módulos"} · ${lessonCount(card.lesson_count)}${card.duration_seconds > 0 ? ` · ${courseDuration(card.duration_seconds)}` : ""}</p>`;
const context = (ctx: PortalContext): [unknown[], unknown] => [["app_public_context", {}], ctx];

export function injectPage(shell: string, page: PortalPage) {
  const property = (name: string, value: string | number) => `<meta property="${name}" content="${escapeHtml(String(value))}"/>`;
  const named = (name: string, value: string) => `<meta name="${name}" content="${escapeHtml(value)}"/>`;
  const head = [
    `<link rel="canonical" href="${escapeHtml(page.canonical)}"/>`,
    property("og:type", "website"), property("og:site_name", page.site), property("og:locale", "pt_BR"), property("og:title", page.title),
    property("og:description", page.description), property("og:url", page.canonical), property("og:image", page.image.url),
    property("og:image:width", 1200), property("og:image:height", 630), property("og:image:alt", page.image.alt),
    named("twitter:card", "summary_large_image"), named("twitter:title", page.title), named("twitter:description", page.description), named("twitter:image", page.image.url),
    `<script type="application/ld+json">${jsonScript(page.jsonLd)}</script>`,
  ].join("");
  // Substituição por função: `$` no título não vira padrão de replace.
  return shell
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeHtml(page.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, () => named("description", page.description))
    .replace(/<meta name="robots" content="noindex,nofollow"\s*\/?>/, () => named("robots", page.index ? "index,follow" : "noindex,follow"))
    .replace("</head>", () => `${head}</head>`)
    .replace('<div id="root"></div>', () => `<div id="portal-static" class="public-layout portal">${page.body}</div><div id="root"></div><script type="application/json" id="portal-data">${jsonScript({ queries: page.queries })}</script>`);
}

const sorts: [string, string][] = [["recent", "Mais recentes"], ["title", "Ordem alfabética"], ["duration", "Carga horária"]];
export function catalogPage(ctx: PortalContext, data: PortalCatalog, origin: string, imageUrl: string, args: CatalogArgs = { p_query: "", p_page: 1, p_sort: "recent" }, logoUrl: string | null = null): PortalPage {
  const first = (data.page - 1) * data.page_size;
  const pageLink = (page: number, rel: string, label: string) => {
    const query = new URLSearchParams({ ...(args.p_query ? { q: args.p_query } : {}), ...(args.p_sort !== "recent" ? { ordem: args.p_sort } : {}), page: String(page) });
    return `<a class="button" href="/?${escapeHtml(query.toString())}" rel="${rel}">${label}</a>`;
  };
  const cards = data.items.map((item) => `<li class="portal-card"><a href="${coursePath(item.slug)}">${cover(item)}<h2>${escapeHtml(item.title)}</h2></a>${meta(item)}${rating(item.rating)}${item.summary ? `<p class="portal-summary">${escapeHtml(item.summary)}</p>` : ""}</li>`).join("");
  const empty = args.p_query ? "Nenhum curso corresponde à busca." : data.total > 0 ? "Nenhum curso nesta página." : "Nenhum curso publicado no portal.";
  const body = `<section class="portal-hero"><h1>${escapeHtml(data.title)}</h1>${data.subtitle ? `<p>${escapeHtml(data.subtitle)}</p>` : ""}</section>`
    + `<form class="portal-tools" role="search" action="/" method="get"><input type="search" name="q" value="${escapeHtml(args.p_query)}" maxlength="200" aria-label="Buscar cursos" placeholder="Buscar no catálogo"/>`
    + `<select name="ordem" aria-label="Ordenar cursos">${sorts.map(([value, label]) => `<option value="${value}"${value === args.p_sort ? " selected" : ""}>${label}</option>`).join("")}</select><button class="button" type="submit">Buscar</button></form>`
    + (cards ? `<ul class="portal-grid">${cards}</ul>` : `<p class="portal-empty">${empty}</p>`)
    + (data.total > data.page_size ? `<nav class="portal-pager" aria-label="Paginação">${data.page > 1 ? pageLink(data.page - 1, "prev", "Página anterior") : ""}${first + data.items.length < data.total ? pageLink(data.page + 1, "next", "Próxima página") : ""}</nav>` : "");
  return {
    status: 200, title: `${data.title} · ${ctx.name}`, description: cut(data.subtitle || `Cursos de ${ctx.name}.`), canonical: `${origin}/`, site: ctx.name,
    image: { url: imageUrl, alt: data.title },
    jsonLd: { "@context": "https://schema.org", "@type": "ItemList", itemListElement: data.items.map((item, i) => ({ "@type": "ListItem", position: first + i + 1, url: `${origin}${coursePath(item.slug)}` })) },
    body: frame(ctx, "/app/cursos", logoUrl, body), queries: [context(ctx), [["app_portal_catalog", args], data]],
    index: !args.p_query && args.p_sort === "recent" && args.p_page === 1,
  };
}

function plans(ctx: PortalContext, course: PortalCourse["course"], back: string) {
  if (course.access_mode === "subscribers") return `<section class="portal-plans"><p>Este curso faz parte da assinatura da plataforma.</p><a class="button primary" href="/checkout">Ver planos</a></section>`;
  if (course.access_mode === "members") return `<section class="portal-plans"><p>Este curso é liberado para quem tem conta.</p>${signup(ctx, back)}</section>`;
  if (!course.unlock_plans.length) return "";
  const label = course.unlock_plans.length === 1 ? "Comprar este curso" : "Comprar";
  return `<section class="portal-plans" aria-labelledby="portal-plans-title"><h2 id="portal-plans-title">Planos que liberam este curso</h2><ul>${course.unlock_plans.map((plan) =>
    `<li><h3>${escapeHtml(plan.name)}</h3><p>${plan.access_months === 1 ? "1 mês de acesso" : `${plan.access_months} meses de acesso`}</p><p>${money.format(plan.price_cents / 100)}</p><a class="button primary" href="/checkout?plano=${enc(plan.slug)}">${label}</a></li>`).join("")}</ul></section>`;
}
function workload(seconds: number) {
  const total = Math.ceil(seconds / 60), hours = Math.floor(total / 60), rest = total % 60;
  return `PT${hours ? `${hours}H` : ""}${rest || !hours ? `${rest}M` : ""}`;
}
export function coursePage(ctx: PortalContext, data: PortalCourse, origin: string, imageUrl: string, logoUrl: string | null = null): PortalPage {
  const course = data.course, path = coursePath(course.slug), back = `/app${path}`;
  const lessons = data.modules.flatMap((m) => m.sections.flatMap((s) => s.lessons.map((lesson) => ({ module: m.slug, lesson }))));
  const firstPreview = lessons.find((item) => item.lesson.preview);
  const syllabus = data.modules.map((m) => `<h3>${escapeHtml(m.title)}</h3>${m.sections.filter((s) => s.lessons.length).map((s) => `${s.is_default ? "" : `<h4>${escapeHtml(s.title)}</h4>`}<ol>${s.lessons.map((lesson) => {
    const target = lessonPath(course.slug, m.slug, lesson.id);
    return `<li><a href="${lesson.preview ? target : entrar(`/app${target}`)}"><span>${escapeHtml(lesson.title)}</span>${lesson.duration_seconds > 0 ? `<small>${minutes(lesson.duration_seconds)}</small>` : ""}<span class="portal-lesson-state">${lesson.preview ? "Prévia" : "Fechada"}</span></a></li>`;
  }).join("")}</ol>`).join("")}`).join("");
  const testimonials = data.testimonials.length ? `<section class="portal-testimonials" aria-labelledby="portal-testimonials-title"><h2 id="portal-testimonials-title">O que dizem os alunos</h2><ul>${data.testimonials.map((t) =>
    `<li><figure><blockquote>${escapeHtml(t.comment)}</blockquote>${t.name ? `<figcaption>${escapeHtml(t.name)}</figcaption>` : ""}</figure></li>`).join("")}</ul></section>` : "";
  const body = `<article class="portal-course"><header class="portal-hero">${cover(course)}<h1>${escapeHtml(course.title)}</h1>${rating(course.rating)}${paragraphs(course.description)}${meta(course)}`
    + (firstPreview ? `<p class="portal-cta"><a class="button primary" href="${lessonPath(course.slug, firstPreview.module, firstPreview.lesson.id)}">Assistir à prévia</a></p>` : "")
    + `</header>${plans(ctx, course, back)}<section class="portal-syllabus" aria-labelledby="portal-syllabus-title"><h2 id="portal-syllabus-title">Conteúdo do curso</h2>${syllabus}</section>${testimonials}</article>`;
  const description = cut(course.summary || `Curso de ${ctx.name}.`);
  return {
    status: 200, title: `${course.title} · ${ctx.name}`, description, canonical: `${origin}${path}`, site: ctx.name, image: { url: imageUrl, alt: course.title },
    jsonLd: {
      "@context": "https://schema.org", "@type": "Course", name: course.title, description, url: `${origin}${path}`, image: imageUrl, inLanguage: "pt-BR",
      provider: { "@type": "Organization", name: ctx.name, url: `${origin}/` },
      ...(course.duration_seconds > 0 ? { hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online", courseWorkload: workload(course.duration_seconds) } } : {}),
      ...(course.rating ? { aggregateRating: { "@type": "AggregateRating", ratingValue: course.rating.average, ratingCount: course.rating.count, bestRating: 5, worstRating: 1 } } : {}),
      ...(course.unlock_plans.length ? { offers: course.unlock_plans.map((plan) => ({ "@type": "Offer", category: "Paid", price: (plan.price_cents / 100).toFixed(2), priceCurrency: "BRL", url: `${origin}/checkout?plano=${enc(plan.slug)}` })) } : {}),
    },
    body: frame(ctx, back, logoUrl, body), queries: [context(ctx), [["app_portal_course", { p_slug: course.slug }], data]], index: true,
  };
}

export function lessonPage(ctx: PortalContext, data: PortalLesson, origin: string, imageUrl: string, logoUrl: string | null = null): PortalPage {
  const { lesson, course, module } = data, path = lessonPath(course.slug, module.slug, lesson.id), back = `/app${path}`;
  const body = `<article class="portal-lesson"><p class="portal-trail"><a href="${coursePath(course.slug)}">${escapeHtml(course.title)}</a> · ${escapeHtml(module.title)}</p><h1>${escapeHtml(lesson.title)}</h1>`
    // O áudio tem a altura do conteúdo (`is-audio`): vai com o texto do primeiro quadro do PreviewPlayer, para a troca não saltar.
    + `${!lesson.has_media ? "" : lesson.type === "audio" ? '<div class="portal-player is-audio"><p>Preparando a prévia…</p></div>' : '<div class="portal-player"></div>'}${paragraphs(lesson.body)}`
    + `<aside class="portal-signup" aria-labelledby="portal-signup-title"><h2 id="portal-signup-title">Continue o curso</h2><p>${ctx.registration_enabled ? "Crie sua conta ou entre" : "Entre"} para assistir às aulas fechadas.</p>${signup(ctx, back)}<a class="button" href="${coursePath(course.slug)}">Ver o curso</a></aside></article>`;
  return {
    status: 200, title: `${lesson.title} · ${course.title} · ${ctx.name}`, description: cut(plainParagraphs(lesson.body).join(" ") || `Aula de prévia do curso ${course.title}.`),
    canonical: `${origin}${path}`, site: ctx.name, image: { url: imageUrl, alt: course.title },
    jsonLd: { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [[ctx.name, `${origin}/`], [course.title, `${origin}${coursePath(course.slug)}`], [lesson.title, `${origin}${path}`]]
      .map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) },
    body: frame(ctx, back, logoUrl, body), queries: [context(ctx), [["app_portal_lesson", { p_id: lesson.id }], data]], index: true,
  };
}

export function sitemapXml(origin: string, data: PortalSitemap) {
  const urls = [`${origin}/`, ...data.courses.flatMap((c) => [`${origin}${coursePath(c.slug)}`, ...c.previews.map((p) => `${origin}${lessonPath(c.slug, p.module_slug, p.id)}`)])];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `<url><loc>${escapeHtml(url)}</loc></url>`).join("\n")}\n</urlset>\n`;
}
export const robotsTxt = (origin: string) => `User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /admin/\nSitemap: ${origin}/sitemap.xml\n`;
