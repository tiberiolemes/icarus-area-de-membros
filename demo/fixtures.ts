import type { Material, Plan, Post, Profile, Ticket } from "../src/api";
import { demoAccounts } from "./accounts";

export type Row = Record<string, unknown> & { id: string };
export const demoId = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
export const date = new Date().toISOString();
export const futureDay = new Date(Date.now() + 7 * 86_400_000).toISOString();
export const event = {
  id: demoId(81), title: "Oficina · Planeje o primeiro curso", guest: "Equipe de demonstração",
  description: "Traga o tema da sua trilha para montar a primeira versão da ementa.",
  starts_at: futureDay, revision: 0, duration_minutes: 60,
  can_access: true, can_rsvp: true, status: "published", access_mode: "plans", plan_ids: [demoId(21)], meeting_url: "",
};
const text = (content: string) => `<p>${content}</p>`;
const names = [
  ["estrutura-cursos", "Estratégia de cursos digitais", "Organize aulas, materiais e entregas para criar uma experiência de aprendizagem clara."],
  ["onboarding-equipes", "Onboarding de equipes", "Crie uma trilha de integração para a primeira semana de novas pessoas."],
  ["comunicacao-no-trabalho", "Comunicação no trabalho", "Transforme combinados em hábitos de comunicação que a equipe pode aplicar."],
  ["design-system", "Design System para produtos", "Documente os componentes e as decisões visuais de um produto digital."],
];
const profiles: Profile[] = demoAccounts.map((account, index) => ({
  id: demoId(index + 1), full_name: account.name, email: account.email,
  role: account.role, theme: "light", phone: "", bio: "", company: {},
  plan_name: "Membro Pro · Demonstração", current_plan_id: demoId(21), access_ends_at: null, suspended: false, onboarding_complete: true, auto_advance: false,
}));
export const plans: Plan[] = [
  { id: demoId(21), name: "Membro Pro · Demonstração", slug: "pro-demo", price_cents: 0, access_months: 12,
    benefits: ["Cursos, materiais e comunidade de demonstração"], active: true, interest_free: false, listed: true },
  // Plano avulso do curso Design System, o único com Planos selecionados, para a página do curso mostrar Comprar este curso.
  { id: demoId(22), name: "Design System · Demonstração", slug: "design-system-demo", price_cents: 9900, access_months: 12,
    benefits: ["Curso Design System para produtos"], active: true, interest_free: false, listed: true },
];
export const spaces = [
  { id: demoId(31), name: "Geral", description: "Conversas e apresentações da comunidade de demonstração.", can_post: true },
  { id: demoId(32), name: "Dúvidas de cursos", description: "Compartilhe dúvidas e aprendizados do seu estudo.", can_post: true },
];
const posts: Post[] = [
  ["Bem-vindos à comunidade", "Use este espaço para compartilhar o que você está aprendendo e trocar experiências com outros participantes."],
  ["Como vocês organizam a ementa?", "Estou preparando uma trilha com vídeos, textos e atividades. O que funcionou melhor para vocês?"],
  ["Checklist para publicar um curso", "Revise o currículo, teste o acesso como aluno e confira os materiais antes de publicar."],
].map(([title, body], index) => ({
  id: demoId(40 + index), space_id: spaces[index % spaces.length].id,
  author_name: index === 1 ? "Bianca Reis" : "Rafael Almeida", author_id: demoId(index === 1 ? 3 : 2),
  author_role: index === 1 ? "member" : "admin", plan_name: "Membro Pro", title, body,
  status: index === 2 ? "pending" : "approved", created_at: date, vote_count: 6 - index,
  voted: false, reply_count: 0, can_edit: false,
}));
const tickets: Ticket[] = [{
  id: demoId(50), subject: "Onde encontro o roteiro de aula?", priority: "normal", status: "open",
  created_at: date, messages: [{ id: demoId(51), author_id: profiles[0].id, author_name: profiles[0].full_name,
    body: "Quero usar o roteiro para montar a minha trilha. Em qual pasta ele está?", created_at: date, attachments: [] },
    { id: demoId(52), author_id: profiles[1].id, author_name: profiles[1].full_name,
      body: "Abra Materiais e escolha a pasta Roteiros de curso.", created_at: date, attachments: [] }],
}];
const folder = { id: demoId(61), name: "Roteiros de curso", count: 1 };
export const material: Material = {
  id: demoId(62), folder_id: folder.id, lesson_ids: [demoId(301)], name: "Roteiro de curso",
  description: "Modelo para planejar aulas, materiais e atividades.",
  file_type: "text/plain", size_bytes: 160, can_access: true,
};
export const videoUrl = new URL("./aula.mp4", import.meta.url).href;
export const certificateModel = () => ({ signer_name: "Equipe de demonstração", signer_title: "Coordenação pedagógica", signature_path: null as string | null });
export type ShelfRow = {
  id: string; name: string; url: string; kind: string; category_id: string | null; description: string; uses: string[]; alternative_to: string;
  getting_started: string; level: string; requirements: string[]; cost: string; tested: boolean; featured: boolean; status: "draft" | "published";
  github: { repo: string; stars: number | null; pushed_at: string | null } | null;
};
// Prateleira fictícia: duas categorias e três itens, um deles rascunho. A ordem da lista é a da página.
export const shelfModel = () => ({
  categories: [{ id: demoId(401), name: "Automação (exemplo)" }, { id: demoId(402), name: "Escrita (exemplo)" }],
  items: [
    { id: demoId(411), name: "Organizador de tarefas (exemplo)", url: "https://github.com/exemplo/organizador", kind: "tool", category_id: demoId(401),
      description: "Organiza tarefas do dia em listas curtas.", uses: ["Listar as tarefas do dia", "Lembrar prazos"], alternative_to: "Planilhas",
      getting_started: "npm i -g organizador\norganizador hoje", level: "easy", requirements: ["Node 20"], cost: "free", tested: true, featured: true,
      status: "published", github: { repo: "exemplo/organizador", stars: 1240, pushed_at: "2026-11-20T12:00:00Z" } },
    { id: demoId(412), name: "Editor de rascunhos (exemplo)", url: "https://exemplo.com.br/editor", kind: "app", category_id: demoId(402),
      description: "Escreve rascunhos com sugestões de revisão.", uses: ["Revisar textos"], alternative_to: "", getting_started: "", level: "medium",
      requirements: ["Conta no editor"], cost: "freemium", tested: false, featured: false, status: "published", github: null },
    { id: demoId(413), name: "Rascunho de indicação (exemplo)", url: "https://exemplo.com.br/rascunho", kind: "skill", category_id: demoId(401),
      description: "Indicação ainda em preparo.", uses: [], alternative_to: "", getting_started: "", level: "easy", requirements: [], cost: "paid",
      tested: false, featured: false, status: "draft", github: null },
  ] as ShelfRow[],
});
export const accessScreenModel = () => ({ layout: "split", flipped: false, title: "", description: "", text_color: "white", background: "default",
  background_path: null as string | null, logo_path: null as string | null, logo_ratio: null as number | null });

export function seed() {
  const courses: Row[] = names.map(([slug, title, description], index) => ({
    id: demoId(100 + index), slug, title, description: text(description), status: "published",
    access_mode: index === 3 ? "plans" : "members", plan_ids: index === 3 ? [demoId(22)] : [],
    // Nome e cargo nulos: o curso usa o modelo global de certificado.
    certificate_enabled: index === 0, signer_name: null, signer_title: null, order_index: index,
    // Só o primeiro curso tem capa, para a demonstração mostrar o cartão com imagem e o cartão só com título.
    cover_url: index === 0 ? "demo/capa-estrategia.svg" : null, cover_focus: "50% 50%", has_cover: index === 0,
  }));
  const modules: Row[] = courses.map((course, index) => ({
    id: demoId(200 + index), course_id: course.id, slug: "primeiros-passos",
    title: "Primeiros passos", status: "published", order_index: 0, access_mode: "inherit",
  }));
  // O primeiro curso usa só Curso > Módulo > Aulas, com a seção automática; os outros mostram uma seção criada pela equipe.
  const sections: Row[] = modules.map((module, index) => index === 0
    ? { id: demoId(250 + index), module_id: module.id, title: "Aulas do módulo", status: "published", order_index: -1, is_bonus: false, is_default: true }
    : { id: demoId(250 + index), module_id: module.id, title: "Fundamentos", status: "published", order_index: 0, is_bonus: false, is_default: false });
  const lessons: Row[] = sections.flatMap((section, index) => [
    ["objetivos", "Defina os objetivos da trilha", "text"],
    ["modulos-e-aulas", "Organize módulos e aulas", "video"],
    ["publique", "Revise a experiência do aluno", "text"],
  ].map(([slug, title, type], order) => ({
    id: demoId(300 + index * 10 + order), section_id: section.id, module_id: section.module_id,
    // A primeira aula do primeiro curso é prévia, para o portal público da demonstração abrir uma aula sem conta.
    slug, title, type, status: "published", order_index: order, is_preview: index === 0 && order === 0,
    duration_seconds: type === "video" ? 12 : 120,
    body: text("Use um objetivo por aula, um material de apoio quando necessário e uma atividade para aplicar o que aprendeu."),
    storage_path: type === "video" ? "simulacao/aula.mp4" : null,
  })));
  return {
    profiles: structuredClone(profiles), posts: structuredClone(posts), tickets: structuredClone(tickets),
    records: { courses, modules, sections, lessons, material_folders: [folder],
      // O editor da aula mostra o estado e se o arquivo já subiu: sem storage_path, o roteiro apareceria como Sem arquivo.
      materials: [{ ...material, status: "published", access_mode: "members", plan_ids: [], storage_path: "simulacao/roteiro.txt" }], events: [{ ...event }], spaces, plans,
      orders: [{ id: demoId(71), user_id: demoId(1), amount_cents: 9900, method: "PIX", status: "paid", created_at: date, paid_at: date, finalized_at: date }],
      podcast_episodes: [{ id: demoId(78), youtube_id: "qaOpExample", kind: "podcast", title: "Episódio de demonstração",
        description: "Episódio fictício para testar o editor.", published_at: date, status: "draft", is_featured: false,
        chapters: [], spotify_url: null, watched: false }],
      audit_events: [{ id: demoId(73), actor_id: demoId(2), actor_name: profiles[1].full_name, action_label: "Criação", target_label: "Encontro",
        target_id: event.id, target_name: event.title, target_path: "/admin/encontros", created_at: date, reason: null }] } as Record<string, Row[]>,
    replies: [] as Row[], feedbacks: [{ id: demoId(74), author_name: profiles[0].full_name, kind: "suggestion", status: "new",
      body: "Sugestão fictícia: incluir um índice nos materiais.", excerpt: "Sugestão fictícia: incluir um índice nos materiais.",
      created_at: date, revision: 1, has_screenshot: false }] as Row[],
    alertsRead: [] as string[], launches: [] as string[], eventRsvps: [] as string[], ratingSkips: [] as string[],
    // Avaliações de alunos fictícios, fora das contas de entrada, para o painel ter conteúdo e o primeiro curso
    // chegar às 5 avaliações da média pública, com dois depoimentos marcados.
    ratings: [
      [91, 3, "Bianca Reis", "course", demoId(100), 5, "Comentário fictício. A trilha me ajudou a organizar o primeiro curso da equipe.", true],
      [92, 3, "Bianca Reis", "lesson", demoId(300), 4, "Comentário fictício. O exemplo de objetivo por aula ficou claro.", false],
      [93, 3, "Bianca Reis", "lesson", demoId(301), 3, "", false],
      [94, 4, "Caio Nogueira", "course", demoId(100), 4, "Comentário fictício. Os modelos de ementa pouparam horas de planejamento.", true],
      [95, 5, "Débora Lins", "course", demoId(100), 5, "", false],
      [96, 6, "Eduardo Matos", "course", demoId(100), 5, "Comentário fictício. Gostei do ritmo das aulas.", false],
      [97, 7, "Fernanda Alves", "course", demoId(100), 4, "", false],
    ].map(([n, owner, member_name, target, target_id, stars, comment, featured]) => ({ id: demoId(Number(n)), owner: demoId(Number(owner)), member_name,
      target, target_id, stars, comment, featured, created_at: date, updated_at: date })) as Row[],
    progress: { [profiles[0].id]: { [demoId(300)]: { completed: true, position_seconds: 0 },
      [demoId(301)]: { completed: false, position_seconds: 4 } } } as Record<string, Record<string, { completed: boolean; position_seconds: number }>>,
    favorites: {} as Record<string, boolean>,
    lessonComments: [{ id: demoId(75), lesson_id: demoId(301), owner: demoId(1), author_name: profiles[0].full_name,
      body: "Comentário fictício: posso usar este roteiro em outros cursos?", status: "pending", created_at: date }] as Row[], notes: [] as Row[], presentations: {
      [demoId(301)]: {
        subtitle: "Da ementa à primeira aula pronta",
        chapters: [{ title: "Defina o objetivo", start_seconds: 0, duration_seconds: 6 },
          { title: "Organize a sequência", start_seconds: 6, duration_seconds: 6 }],
        checklist: [{ id: "objetivo", label: "Defini o objetivo da aula" },
          { id: "atividade", label: "Planejei uma atividade prática" }],
      },
    } as Record<string, unknown>,
    checklists: {} as Record<string, string[]>,
    installation: { name: "Icarus", name_revision: 0, modules: {} as Record<string, boolean>, certificate: certificateModel(),
      brand_color: "#000000", portal_enabled: false, portal_title: "Cursos", portal_subtitle: "", access_screen: accessScreenModel(),
      shelf_name: "Prateleira", shelf_intro: "" },
    shelf: shelfModel(),
  };
}

export const legalVersions = [
  { id: demoId(71), kind: "terms", title: "Termos da demonstração", body: text("Esta experiência usa dados fictícios e guarda alterações apenas nesta sessão do navegador."), version: "demo" },
  { id: demoId(72), kind: "privacy", title: "Privacidade da demonstração", body: text("Use apenas os dados de teste fornecidos na tela de entrada."), version: "demo" },
];
