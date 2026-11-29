# Avaliações de aulas, cursos e encontros Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alunos avaliam aulas, cursos e encontros ao vivo com 1 a 5 estrelas e comentário opcional, ganhando pontos no ranking, com convites nos momentos certos, painel interno e média e depoimentos no catálogo.

**Architecture:** Uma tabela `public.ratings` com uma coluna por alvo e RPCs `security definer` concentram regras de quem pode avaliar, pontos, convites e exibição pública. O ranking ganha três tipos no mecanismo de eventos que já existe. As telas reaproveitam `Modal`, `Form`, `QueryState` e um componente novo de estrelas.

**Tech Stack:** React 19, TypeScript, TanStack Query, Radix Dialog, lucide-react, Vitest e Testing Library, Supabase Postgres.

**Spec:** `docs/superpowers/specs/2026-11-28-avaliacoes-design.md` (copiar de `~/ai/projetos/icarus-area-de-membros/docs/2026-11-28-avaliacoes-design.md` ao criar o branch). Referência visual do convite: `~/ai/projetos/icarus-area-de-membros/imagens/2026-11-28-melhorias-painel/10-avaliacao-referencia.png`.

**Base:** branch `feat/avaliacoes` criado a partir de `feat/melhorias-painel-2-13` (PR #28), porque usa o avanço automático, a exclusão definitiva e o painel da 2.13.0. Se o PR #28 já tiver merge, criar a partir do `main`.

## Global Constraints

- Ler `AGENTS.md`, a skill Ponytail e `supabase-grants-checklist` antes de tocar banco. Sem dependência nova.
- Português brasileiro; sem travessão como separador; dois pontos só antes de lista; sentence case. Isso vale também para os textos do convite (o texto da referência tem travessão e não pode ser copiado como está).
- DS Icarus: Inter, tokens, alvo de 44 px, campo de 16 px, foco de 2 px afastado 3 px, 360 px sem rolagem horizontal, claro e escuro.
- Migrations novas (nomes abaixo, sempre depois de `202611280007`), com `begin;` e `commit;` em linhas próprias; toda função nova com `revoke execute ... from public, anon, authenticated, service_role` e `grant` mínimo; tabela nova com RLS e `revoke all`; recriar função sempre a partir da última definição (laço de `for f in supabase/migrations/*.sql`).
- Só alunos (`role = 'member'`) avaliam. Média pública e ranking contam só membros não suspensos, com `demo` igual ao de quem vê.
- A demo (`demo/transport.ts`, `demo/fixtures.ts`) responde a toda RPC nova.
- Toda tela alterada atualiza o artigo da Central de ajuda e o tour, se citar o que mudou.
- Textos fixos:
  - Aviso de depoimento: "Seu comentário pode aparecer como depoimento na página do curso, com seu primeiro nome e a inicial do sobrenome."
  - Botões do convite: "Enviar avaliação" e "Pular".
  - Bloco da aula: "Avalie esta aula".
  - Botão do curso: "Avaliar curso" ou "Editar avaliação".
  - Rótulos do ranking: "Avaliar uma aula", "Avaliar um encontro", "Avaliar um curso".
- Pontos: `rating_lesson` 2, `rating_event` 3, `rating_course` 10, uma vez por item.
- Média pública só com 5 avaliações ou mais; formato "4,8 · 23 avaliações".
- Curso avaliável com `completed_lessons * 10 >= total_lessons * 3` (30% das aulas do curso, com os totais de `app_private.course_json`).

### Como rodar as verificações

Mesmos comandos da 2.13.0 (`docs/superpowers/plans/2026-11-28-melhorias-painel.md`, seção "Como rodar as verificações"): `npx vitest run <arquivo>`, `npm test`, `npm run typecheck`, `node scripts/test-integrations.mjs`, `node --test scripts/clean-install.test.mjs scripts/local.test.mjs` e o banco descartável da memória `reference_banco_descartavel_para_testar_migration_do_icarus` (criar a rede à mão antes do `db start`).

## Review Focus

1. Duas abas avaliam o mesmo item ao mesmo tempo: fica uma avaliação só, e só um ponto (teste na Task 1).
2. Avaliar só com estrelas pela contagem do avanço automático não apaga um comentário já escrito (teste nas Tasks 1 e 6).
3. Comentário só com espaços vira vazio e não pode ser marcado como depoimento (testes nas Tasks 1 e 4).
4. Exatamente 4 avaliações não mostram média; a 5ª mostra; avaliação de membro suspenso não conta (teste na Task 5).
5. Falha ao buscar convites não mostra erro nem cartão; o aluno segue navegando (teste na Task 7).

---

### Task 1: Tabela de avaliações e gravação

**Files:**
- Create: `supabase/migrations/202611290001_ratings.sql`, `supabase/tests/ratings.sql`
- Modify: `demo/transport.ts`, `demo/fixtures.ts`, `docs/CONTRACT.md`, `docs/data-dictionary.md`

**Interfaces:**
- Produces:
  - `public.ratings(id uuid pk default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, lesson_id uuid references public.lessons(id) on delete cascade, course_id uuid references public.courses(id) on delete cascade, event_id uuid references public.live_events(id) on delete cascade, stars smallint not null check (stars between 1 and 5), comment text not null default '' check (length(comment) <= 2000), featured boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now())` com `check (num_nonnulls(lesson_id, course_id, event_id) = 1)`, `check (not featured or (course_id is not null and comment <> ''))` e índices únicos parciais por (usuário, alvo). RLS ligado, `revoke all`.
  - `public.live_event_joins(event_id uuid references public.live_events(id) on delete cascade, user_id uuid references public.profiles(id) on delete cascade, first_at timestamptz not null default now(), primary key(event_id, user_id))`, RLS ligado, `revoke all`.
  - `app_live_event_link` recriada a partir de `202611250004_installation_modules.sql`: quando `p_recording` é falso e o link sai, grava em `live_event_joins` com `on conflict do nothing`.
  - `app_rate(p_target text, p_id uuid, p_stars integer, p_comment text default null) returns jsonb` → `{id, target, stars, comment, featured, first}`; `authenticated`; `p_target in ('lesson','course','event')`; `throttle(u, 'rating', 30)`; `p_comment` nulo mantém o comentário atual, texto é aparado e vazio vira `''`; mudar o comentário de uma avaliação `featured` desliga `featured`; `first` verdadeiro só na criação. Falhas, literais: "Somente alunos avaliam.", "Escolha de 1 a 5 estrelas.", "Comentário com até 2.000 caracteres.", "Conclua a aula para avaliar.", "Avalie o curso a partir de 30% das aulas concluídas.", "A avaliação deste encontro não está disponível.".
  - Regras: aula concluída pelo aluno (`lesson_progress.completed_at`); curso com a regra de 30% da seção Global; encontro publicado já terminado há no máximo 7 dias, com linha em `live_event_rsvps` ou `live_event_joins`.
  - `app_my_rating(p_target text, p_id uuid) returns jsonb` → `{stars, comment, featured, updated_at}` ou `null`; `authenticated`.

- [ ] **Step 1: Teste que falha** (`supabase/tests/ratings.sql`, molde de `supabase/tests/lesson_youtube.sql`): admin recusado com "Somente alunos avaliam."; aula não concluída recusada; aula concluída grava com `first = true`; segunda chamada atualiza com `first = false` e uma linha só; `p_comment` nulo mantém o comentário; comentário só com espaços vira `''`; 6 estrelas recusadas; curso com 2 de 10 aulas recusado e com 3 de 10 aceito; encontro sem presença recusado, com presença terminado há 2 dias aceito, terminado há 8 dias recusado; `app_live_event_link(..., false)` grava em `live_event_joins`; `authenticated` sem `select` em `ratings`; excluir a aula como postgres apaga a avaliação.
- [ ] **Step 2: Rodar e ver falhar** (`relation "public.ratings" does not exist`).
- [ ] **Step 3: Migration**, com `revoke`/`grant` e `notify pgrst, 'reload schema';`.
- [ ] **Step 4: Aplicar, rodar o teste, o instalador e todos os `supabase/tests/*.sql`.** Expected: saída 0.
- [ ] **Step 5: Demo e documentos** (`app_rate` grava em `state`, `app_my_rating` lê), commit: `feat: tabela de avaliações e gravação pelo aluno`.

---

### Task 2: Pontos de avaliação no ranking

**Files:**
- Create: `supabase/migrations/202611290002_rating_ranking.sql`, `supabase/tests/rating_ranking.sql`
- Modify: `src/pages/ranking.tsx:10` (`actions`), `src/pages/help-articles-member.ts` (artigo `ranking`), `demo/transport.ts` (regras do ranking)

**Interfaces:**
- Consumes: `public.ratings` (Task 1).
- Produces:
  - Constraint de `app_private.ranking_events.kind` passa a aceitar `rating_lesson`, `rating_course` e `rating_event`.
  - `app_private.record_ranking_event` recriada a partir de `202611230033_ranking.sql` com os três ramos (destinatário `new.user_id`, fonte o id do alvo); três gatilhos `after insert on public.ratings` com `when` por coluna de alvo.
  - `public.app_ranking` recriada a partir de `202611250004_installation_modules.sql`: regras `('rating_lesson', 2, 6), ('rating_event', 3, 7), ('rating_course', 10, 8)` e validade "existe avaliação do destinatário para esse alvo".
  - `public.app_admin_delete` recriada a partir de `202611280002_content_delete.sql`: apaga também `ranking_events` com `kind = 'rating_lesson'` e `source_id` das aulas apagadas.

- [ ] **Step 1: Teste que falha**: avaliar aula, curso e encontro gera 2, 10 e 3 pontos; atualizar não pontua de novo; avaliação de admin não pontua; membro suspenso fica fora; excluir a aula para sempre tira os 2 pontos; `app_ranking` devolve as três regras em `rules`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Migration**; `ranking.tsx` ganha os três rótulos literais (o de encontro com `module: "live_events"`); artigo `ranking` cita os três tipos e os valores.
- [ ] **Step 4: Rodar SQL, instalador, `npx vitest run src/pages/ranking.test.tsx src/ranking.test.tsx` (o que existir) e `npm run typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit**: `feat: avaliações valem pontos no ranking`.

---

### Task 3: Convites pendentes

**Files:**
- Create: `supabase/migrations/202611290003_rating_prompts.sql`, `supabase/tests/rating_prompts.sql`
- Modify: `demo/transport.ts`, `docs/CONTRACT.md`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `public.rating_prompt_dismissals(user_id uuid references public.profiles(id) on delete cascade, kind text check (kind in ('course_30','course_done','event')), target_id uuid not null, created_at timestamptz default now(), primary key(user_id, kind, target_id))`, RLS, `revoke all`. Sem chave estrangeira no alvo: um registro de item excluído não tem efeito.
  - `app_rating_prompt() returns jsonb` → `{kind, target, id, title, rating}` ou `null`, no máximo um convite, nesta prioridade:
    1. `event`: encontro terminado há até 7 dias, avaliável pela regra da Task 1, sem avaliação e sem dispensa; o mais recente;
    2. `course_done`: curso com todas as aulas concluídas, sem dispensa e sem avaliação ou com avaliação anterior à última conclusão (o cartão vem com `rating` preenchido);
    3. `course_30`: curso avaliável pela regra de 30%, sem avaliação e sem dispensa.
  - `app_rating_prompt_dismiss(p_kind text, p_id uuid) returns void`.
  - Ambas `authenticated`, só para membros (para outros papéis, `app_rating_prompt` devolve `null`).

- [ ] **Step 1: Teste que falha**: sem progresso devolve `null`; 30% devolve `course_30`; dispensar e chamar de novo devolve `null`; concluir tudo devolve `course_done` com a nota antiga preenchida; atualizar a nota some com o convite; encontro recente com presença tem prioridade; admin recebe `null`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Migration**; demo devolve `null` por padrão.
- [ ] **Step 4: Rodar SQL e instalador.** Expected: PASS.
- [ ] **Step 5: Commit**: `feat: convites de avaliação nos momentos certos`.

---

### Task 4: Painel de avaliações

**Files:**
- Create: `supabase/migrations/202611290004_rating_admin.sql`, `supabase/tests/rating_admin.sql`, `src/pages/admin-ratings.tsx`, `src/admin-ratings.test.tsx`
- Modify: `src/shell.tsx:68` (`adminNav`, grupo Conteúdo), `src/main.tsx` (rota `/admin/avaliacoes`, papéis admin e instructor), `src/pages/help-paths.ts` (`/admin/avaliacoes` → `avaliacoes`), `src/pages/help-articles-team.ts` (artigo novo `avaliacoes`), `demo/transport.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `app_admin_ratings(p_target text default null, p_course_id uuid default null, p_from date default null, p_through date default null, p_page integer default 1) returns jsonb` → `{summary: {count, average, distribution: [n1, n2, n3, n4, n5]}, items: [{id, target, target_title, course_title, stars, comment, featured, member_name, created_at}], total, page, page_size: 20}`; papéis admin e instructor; só avaliações de membros.
  - `app_admin_rating_feature(p_id uuid, p_featured boolean) returns jsonb` → `{id, featured}`; só admin; só avaliação de curso com comentário; auditoria `feature`/`unfeature` com rótulos em `app_admin_audit` (recriar a partir de `202611280002`).
  - Tela `AdminRatings()` no padrão `AdminSurface`: filtros (tipo, curso, período), cartões de média, contagem e distribuição, lista com estrelas, comentário, aluno, data e, para admin em avaliação de curso com comentário, o interruptor "Mostrar como depoimento". Item de menu "Avaliações" com ícone `Star`.

- [ ] **Step 1: Testes que falham** (SQL: papéis, filtros, distribuição, recusa de depoimento sem comentário e para instrutor; Vitest: lista e filtros, interruptor só para admin, artigo aberto pela ajuda da tela).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Migration e tela.**
- [ ] **Step 4: Rodar SQL, `npx vitest run src/admin-ratings.test.tsx src/layout.test.tsx`, `npm run typecheck` e conferir no navegador (demo, 360 e 1280 px, claro e escuro).**
- [ ] **Step 5: Commit**: `feat: painel de avaliações para admin e instrutor`.

---

### Task 5: Média e depoimentos públicos

**Files:**
- Create: `supabase/migrations/202611290005_rating_public.sql`, `supabase/tests/rating_public.sql`, `src/course-rating.test.tsx`
- Modify: `src/pages/catalog.tsx` (`ShowcaseCard`, `CourseFeature`), `src/pages/learning.tsx:92` (`CoursePage`), `src/api.ts` (tipos de curso), `demo/fixtures.ts`, artigo `cursos` (`help-articles-member.ts`)

**Interfaces:**
- Consumes: Task 1, Task 4 (`featured`).
- Produces:
  - `app_private.course_json` (recriar a partir de `202611230015_certificate_eligibility.sql`) e `app_catalog_showcase` (a partir de `202611230040_course_showcase.sql`) ganham `rating: {average: number com uma casa, count: integer}` ou `null` abaixo de 5 avaliações.
  - `app_course_testimonials(p_course_id uuid) returns jsonb` → até 6 `{stars, comment, name}` com `name` = primeiro nome e inicial do sobrenome com ponto; só depoimentos marcados, de membros não suspensos; `authenticated` com acesso ao catálogo.
  - Cartão e página do curso mostram "★ 4,8 · 23 avaliações" (estrela `aria-hidden`, texto acessível "Nota 4,8 de 5, 23 avaliações"); página do curso ganha a seção "O que dizem os alunos" quando houver depoimento.

- [ ] **Step 1: Testes que falham** (SQL: 4 avaliações devolvem `null`, a 5ª devolve média; suspenso fora; depoimento só marcado; nome abreviado; Vitest: cartão com e sem média, seção de depoimentos).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Migration e telas.**
- [ ] **Step 4: Rodar SQL, `npx vitest run src/course-rating.test.tsx src/catalog.test.tsx`, `npm run typecheck` e navegador.**
- [ ] **Step 5: Commit**: `feat: média e depoimentos dos cursos no catálogo`.

---

### Task 6: Estrelas e avaliação da aula

**Files:**
- Create: `src/rating.tsx`, `src/rating.test.tsx`
- Modify: `src/pages/learning.tsx` (bloco de conclusão perto de `LessonProgressAction`, contagem do avanço automático), artigo `recursos-da-aula`

**Interfaces:**
- Consumes: `app_rate`, `app_my_rating` (Task 1).
- Produces:
  - `Stars({ value, onChange, label, disabled }: { value: number; onChange?: (stars: number) => void; label: string; disabled?: boolean }): JSX.Element` em `src/rating.tsx`: grupo `role="radiogroup"` com 5 opções "1 estrela" a "5 estrelas", setas do teclado, alvos de 44 px; sem `onChange` vira só leitura.
  - `RatingForm({ target, id, initial, testimonialNotice, onSaved, onSkip, submitLabel }: { target: "lesson" | "course" | "event"; id: string; initial?: { stars: number; comment: string } | null; testimonialNotice?: boolean; onSaved?: (rating) => void; onSkip?: () => void; submitLabel?: string }): JSX.Element`: estrelas, "Comentário (opcional)" com contador até 2.000, o aviso de depoimento quando `testimonialNotice`, "Enviar avaliação" desabilitado sem estrelas, "Pular" quando houver `onSkip`.
  - Aula concluída mostra "Avalie esta aula" com `RatingForm` compacto (nota atual preenchida). A contagem do avanço automático mostra só `Stars` e grava com `p_comment` nulo, sem cancelar a contagem.

- [ ] **Step 1: Testes que falham**: `Stars` com teclado e nomes; `RatingForm` desabilitado sem estrelas e envio com comentário aparado; aula concluída mostra o bloco preenchido; estrelas na contagem gravam com `p_comment: null` e a contagem continua.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar `npx vitest run src/rating.test.tsx src/lesson-auto-advance.test.tsx src/lesson-stitch.test.tsx`, `npm run typecheck` e navegador.**
- [ ] **Step 5: Commit**: `feat: aluno avalia a aula no fim, inclusive na contagem do avanço`.

---

### Task 7: Convite no estilo da referência e avaliação do curso

**Files:**
- Create: `src/pages/rating-invite.tsx`, `src/rating-invite.test.tsx`
- Modify: `src/shell.tsx` (monta o convite para alunos, fora da rota da aula), `src/pages/learning.tsx:92` (`CoursePage`: botão "Avaliar curso" ou "Editar avaliação" a partir de 30%), artigos `cursos` e `encontros`

**Interfaces:**
- Consumes: `app_rating_prompt`, `app_rating_prompt_dismiss` (Task 3), `RatingForm` (Task 6), `app_my_rating` (Task 1).
- Produces: `RatingInvite(): JSX.Element | null` que consulta `app_rating_prompt` uma vez por carregamento da página (controle em memória do módulo, por conta) e mostra no máximo um cartão por visita, no `Modal` do DS, com cabeçalho escuro, marca da instalação e o título do curso ou encontro, como na referência. Títulos: "Como está sendo o curso?" (`course_30`), "Como foi o curso?" (`course_done`), "Como foi o encontro?" (`event`); texto "Leva 5 segundos e ajuda muito." "Pular" chama `app_rating_prompt_dismiss`. Erro na consulta não mostra nada.

- [ ] **Step 1: Testes que falham**: convite aparece fora da aula e não dentro dela; um por visita; "Pular" dispensa e fecha; envio grava e fecha; aviso de depoimento só para curso; erro na consulta não mostra nada; botão do curso aparece só a partir de 30% e abre o formulário preenchido.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar `npx vitest run src/rating-invite.test.tsx src/member-shell.test.tsx src/catalog.test.tsx`, `npm test`, `npm run typecheck` e navegador (comparar com a referência).**
- [ ] **Step 5: Commit**: `feat: convite de avaliação de curso e encontro`.

---

### Task 8: Versão 2.14.0, verificação completa e PR

**Files:** `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/operations.md`, `docs/CONTRACT.md`, `docs/superpowers/plans/` (registro da verificação)

- [ ] **Step 1:** Changelog e guia: aplicar as migrations `202611290001` a `202611290005` e publicar o frontend (nenhuma Edge Function muda).
- [ ] **Step 2:** Verificação local completa (tipos, `npm test`, Edge, instalador, `db reset` com todos os `supabase/tests/*.sql`, `build`, `build:demo`).
- [ ] **Step 3:** Navegador real em aluno e admin, 360 e 1280 px, claro e escuro: avaliar aula, receber o convite de curso aos 30%, pular, concluir e receber o de conclusão preenchido, avaliar encontro, ver pontos no ranking, marcar depoimento e ver média e depoimento no catálogo.
- [ ] **Step 4:** Revisão final do branch e revisão de PR; uma rodada de correção.
- [ ] **Step 5:** Commit `chore: Icarus 2.14.0`, push do branch e PR sem merge.
