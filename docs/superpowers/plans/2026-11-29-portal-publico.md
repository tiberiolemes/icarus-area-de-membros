# Portal público Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Com o **Portal público** ligado, quem não tem conta navega pelo catálogo, abre a página de cada curso e assiste às aulas de prévia, e cada página pública sai do servidor já com título, descrição, endereço canônico, Open Graph, dados estruturados, conteúdo visível e imagem de compartilhamento, além de `sitemap.xml` e `robots.txt`.

**Architecture:** O banco ganha o interruptor, o topo do catálogo, a cor da marca e o **Esconder do portal público**, quatro RPCs `anon-ok` de DTO mínimo e três funções só de serviço (capa, mídia e limite). Uma Edge nova, `portal`, atende as rotas públicas que o Caddy encaminha: busca o `index.html` publicado, injeta o cabeçalho, o conteúdo estático e uma ilha de dados, e gera sob demanda a imagem de 1200 × 630 (SVG com Inter convertido em PNG pelo resvg), guardada por versão no bucket público `icarus-brand`. A `media` ganha `kind=preview` sem sessão. O React semeia o cache com a ilha, monta as telas do visitante e tira o conteúdo estático na mesma pintura.

**Tech Stack:** React 19, TypeScript, TanStack Query, React Router 7, Vitest e Testing Library, Supabase Postgres e Edge Functions (Deno 2), `npm:@cf-wasm/resvg@0.4.0/node`, Inter 4.1 estática, Caddy.

**Spec:** `docs/superpowers/specs/2026-11-29-portal-publico-design.md`

**Base:** branch `feat/portal-publico`, criado do `main` na 2.16.0 (PR #32).

## Global Constraints

- Ler `AGENTS.md`, `DESIGN.md`, a skill Ponytail e `supabase-grants-checklist` antes de tocar banco; as telas novas do visitante carregam antes a skill `frontend-design`. Sem dependência npm nova: a imagem usa `npm:@cf-wasm/resvg@0.4.0/node`, o mesmo módulo da Edge `upload`.
- Português brasileiro; sem travessão como separador; dois pontos só antes de lista; sentence case.
- DS Icarus: Inter, tokens `--stitch-*`, alvo de 44 px, campo de 16 px, foco de 2 px afastado 3 px, 360 px sem rolagem horizontal, AJAX em toda ação. Painel e área do membro nos dois temas; telas do visitante no tema claro, como as telas públicas de hoje.
- Migrations `202611290007_portal_settings.sql` e `202611290008_portal_public.sql`, com `begin;` e `commit;` em linhas próprias e `notify pgrst, 'reload schema';`. Toda função nova com `revoke execute ... from public, anon, authenticated, service_role` e `grant` mínimo. Função recriada sempre a partir da última definição (`grep -l "function public.<nome>" supabase/migrations/*.sql | tail -1`), citada no comentário.
- `anon` executa só `app_public_context`, `app_certificate` e as quatro RPCs do portal (`app_portal_catalog`, `app_portal_course`, `app_portal_lesson`, `app_portal_sitemap`), cada uma com `comment on function ... is 'anon-ok: ...'`. `app_portal_cover`, `app_portal_media` e `app_portal_media_throttle` são só de `service_role`.
- Portal desligado é o comportamento de hoje. As quatro RPCs e `app_portal_media` recusam com "Portal indisponível." antes de qualquer outra regra. A Edge `portal` devolve o `index.html` publicado sem nenhuma alteração (com `noindex,nofollow`) em `/` e `/cursos/...`, e 404 em `sitemap.xml`, `robots.txt` e `/portal-arquivos/...`.
- O visitante vê só curso `published` sem `portal_hidden`, módulos, seções e aulas `published`, conteúdo só de aula `is_preview`, planos ativos com preço da regra **Planos selecionados** (inclusive os fora da lista), nota com 5 avaliações ou mais e depoimentos marcados, contando só autores `role = 'member'`, não suspensos e com `demo = false`.
- Endereços públicos, com `APP_ORIGIN` como origem canônica: `/`, `/cursos/<curso>`, `/cursos/<curso>/<modulo>/~<id-da-aula>`, `/sitemap.xml`, `/robots.txt`, `/portal-arquivos/capa/<curso>/<id-do-upload>`, `/portal-arquivos/imagem/catalogo/<versao>.png` e `/portal-arquivos/imagem/curso/<curso>/<versao>.png` (versão com 16 dígitos hexadecimais). Os endereços `/app/...` não mudam. O membro logado num endereço público vai para o mesmo caminho com `/app` na frente, e `/` vai para `/app/cursos`.
- Padrões: portal desligado, cor da marca `#000000`, título do topo "Cursos", frase do topo vazia, **Esconder do portal público** desmarcado. Cor só no formato `#rrggbb` e com contraste do branco sobre ela de pelo menos 4,5:1 (fórmula WCAG).
- Imagem de compartilhamento: PNG de 1200 × 630, fundo na cor da marca, logo branca (`logo_dark` em SVG ou PNG) ou o nome da instalação, título em até 3 linhas, uma linha de descrição e os números, tudo em branco; guardada em `icarus-brand` como `share/<chave>-<versao>.png`, com a versão calculada do próprio conteúdo.
- Mídia de prévia sem conta: 30 pedidos por minuto por IP (`cf-connecting-ip`, IPv6 por bloco /64, como no checkout), 600 por minuto por instalação, URL de 120 s.
- A demo (`demo/transport.ts`, `demo/fixtures.ts`) responde a toda RPC nova e à mídia `preview`, com o portal desligado por padrão.
- Toda tela alterada atualiza o artigo da Central de ajuda e o tour, se citar o que mudou.
- Textos fixos:
  - Rótulos: "Portal público", "Cor da marca", "Código da cor", "Esconder do portal público", "Título do topo", "Frase do topo".
  - Botões: "Salvar cor", "Salvar topo do catálogo", "Entrar", "Criar conta", "Assistir à prévia", "Comprar este curso" (um plano) ou "Comprar" (vários), "Ver planos", "Ver o curso".
  - Status: "Portal público ligado.", "Portal público desligado.", "Cor da marca salva.", "Topo do catálogo salvo.".
  - Recusas: "Use uma cor no formato #RRGGBB.", "Escolha uma cor mais escura: o texto branco precisa de contraste de pelo menos 4,5:1.", "Informe o título do topo, com até 80 caracteres.", "A frase do topo tem até 200 caracteres.", "Portal indisponível.", "Curso indisponível.", "Aula indisponível.", "Filtro de cursos inválido.".
  - Aviso de depoimento com o portal ligado: "Seu comentário pode aparecer como depoimento na página do curso, aberta ao público, com seu primeiro nome e a inicial do sobrenome." Desligado, fica o aviso de hoje.
  - Marcação da aula no editor: "Aula de prévia liberada aos membros e, com o portal ligado, aos visitantes".

### Como rodar as verificações

Mesmos comandos da seção "Como rodar as verificações" de `docs/superpowers/plans/2026-11-28-melhorias-painel.md`: `npx vitest run <arquivo>`, `npm test`, `npm run typecheck`, `node scripts/test-integrations.mjs` (Edge), `node --test scripts/clean-install.test.mjs scripts/local.test.mjs` (instalador) e o banco descartável da memória `reference_banco_descartavel_para_testar_migration_do_icarus` (cópia em `artefatos/qa-2-17`, `project_id` `icarus-portal-qa`, portas livres; criar a rede à mão antes do `db start`). Teste SQL passa quando `psql -X -A -t -v ON_ERROR_STOP=1` sai 0.

Edge `portal` no navegador local, a partir da Task 6: `deno run --env-file=.local/service.env --env-file=.local/edge.env --allow-net --allow-env supabase/functions/portal/index.ts` (porta 8000, com `APP_ORIGIN=http://127.0.0.1:8088` e `ICARUS_MODE=local`) e, em outro terminal, `ICARUS_PORTAL_EDGE=http://127.0.0.1:8000 npm run dev`. Uma vez pela stack local, `curl http://127.0.0.1:58521/functions/v1/portal/robots.txt` prova o caminho com o prefixo das funções.

## Review Focus

1. Nome do curso, descrição, título do topo ou nome da instalação com `<`, `&`, aspas ou `</script>`: sai escapado no HTML, nos dados estruturados, na ilha de dados e no SVG da imagem, sem quebrar a página (testes nas Tasks 5 e 6).
2. O admin desliga o portal, esconde ou despublica um curso depois de o link e a imagem circularem: a próxima resposta já é a página de hoje ou 404 com `noindex`, a imagem guardada deixa de ser servida e o sitemap tira o curso (testes nas Tasks 2 e 6).
3. Membro logado abre o link público que recebeu: vai direto para a página completa da área, no mesmo curso ou aula, sem passar pelo login nem perder o endereço (testes nas Tasks 7 e 8).
4. `index.html` fora do ar, redirecionado ou sem os marcadores (deploy em andamento, Caddy mal configurado): a Edge não segue redirecionamento nem entra em laço, responde 503 e o Caddy cai no `index.html` estático (teste na Task 6).
5. Título muito longo, sem descrição, sem logo branca, logo WebP ou curso com menos de 5 avaliações: a imagem continua dentro de 1200 × 630, quebra só entre palavras, termina em "…" quando corta e não deixa linha vazia (teste na Task 5).

---

### Task 1: Configurações do portal e cor da marca no banco

**Files:**
- Create: `supabase/migrations/202611290007_portal_settings.sql`, `supabase/tests/portal_settings.sql`
- Modify: `src/brand.tsx`, `src/brand.test.tsx`, `demo/transport.ts`, `demo/fixtures.ts` (`installation`), `docs/CONTRACT.md`, `docs/api.md`, `docs/data-dictionary.md`

**Interfaces:**
- Produces:
  - `app_private.installation_brand` ganha `brand_color text not null default '#000000' check (brand_color ~ '^#[0-9a-f]{6}$')`, `portal_enabled boolean not null default false`, `portal_title text not null default 'Cursos' check (char_length(portal_title) between 1 and 80)` e `portal_subtitle text not null default '' check (char_length(portal_subtitle) <= 200)`.
  - `public.courses.portal_hidden boolean not null default false`.
  - `app_private.white_contrast(p_color text) returns numeric` imutável: `1.05 / (L + 0.05)`, com L = 0,2126 R + 0,7152 G + 0,0722 B e cada canal linearizado (`c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ^ 2.4`).
  - `app_private.portal_open() returns boolean` estável (`portal_enabled` do singleton).
  - `app_admin_save_brand_color(p_color text) returns jsonb` → `{brand_color}`; `require_role(array['admin'])`; apara e passa a minúsculas; recusa o formato e o contraste com as frases da seção Global; audita `save` com alvo `installation_brand` só quando muda.
  - `app_admin_save_portal(p_enabled boolean default null, p_title text default null, p_subtitle text default null) returns jsonb` → `{enabled, title, subtitle}`; só admin; nulo mantém; textos aparados como em `app_admin_save_installation_name`; recusas da seção Global; audita `enable`/`disable` com alvo `portal` quando o interruptor muda e `save`/`portal` quando um texto muda.
  - `app_public_context(text)` recriada a partir de `202611290006_plan_listed.sql` com `brand_color` e `portal_enabled`; `app_bootstrap()` recriada a partir da mesma, com `settings.brand_color`, `settings.portal_enabled`, `settings.portal_title` e `settings.portal_subtitle`.
  - `app_admin_save` recriada a partir de `202611290006`: `courses` aceita `portal_hidden` no `validate_keys`, no insert e no update.
  - `app_admin_audit` recriada a partir de `202611290004_rating_admin.sql`, com o alvo `portal` rotulado "Portal público".
  - `whiteContrast(color: string): number` em `src/brand.tsx`, a mesma fórmula, para o painel (Task 3) e a demo.

- [ ] **Step 1: Teste que falha** (`supabase/tests/portal_settings.sql`, molde de `supabase/tests/plan_listed.sql`):
  - `app_public_context()->>'brand_color' = '#000000'`, `portal_enabled` falso e sem a chave `portal_title`; como admin, `app_bootstrap()->'settings'` traz as quatro chaves, com `portal_title = 'Cursos'` e `portal_subtitle = ''`; curso novo nasce com `portal_hidden = false`.
  - `white_contrast('#000000') = 21`, `white_contrast('#767676') >= 4.5` e `white_contrast('#777777') < 4.5`.
  - `app_admin_save_brand_color(' #1D4ED8 ')` devolve `{"brand_color":"#1d4ed8"}` e grava uma auditoria; repetir não grava outra; `'#777777'` recusa com a frase do contraste; `'azul'` e `'#12345'` com a do formato; membro e instrutor recusados.
  - `app_admin_save_portal(true, null, null)` liga e audita `enable`/`portal`; repetir não audita; `(null, '  Escola  ', null)` grava `Escola`; título `''` ou com 81 caracteres recusa; frase com 201 recusa; `(null, null, null)` não muda nada.
  - `app_admin_save('courses', <id>, '{"portal_hidden":true}')` grava; `anon` sem `execute` nas duas RPCs novas; `app_admin_audit` lista o evento com o rótulo "Portal público".
- [ ] **Step 2: Rodar e ver falhar** (`column "brand_color" does not exist`).
- [ ] **Step 3: Migration**, com `revoke`/`grant` e `notify pgrst`.
- [ ] **Step 4: Aplicar, rodar este teste, todos os `supabase/tests/*.sql` e o instalador.** Expected: saída 0.
- [ ] **Step 5: `whiteContrast` com teste** em `src/brand.test.tsx` (21 para `#000000`, ≥ 4,5 para `#767676`, < 4,5 para `#777777`); `npx vitest run src/brand.test.tsx`. Expected: PASS.
- [ ] **Step 6: Demo e documentos.** `state.installation` ganha `brand_color: "#000000"`, `portal_enabled: false`, `portal_title: "Cursos"` e `portal_subtitle: ""`; o `app_public_context` da demo devolve `brand_color` e `portal_enabled`; `app_admin_save_brand_color` e `app_admin_save_portal` gravam em `state.installation` com as mesmas recusas. Contrato, `api.md` e dicionário de dados com os campos e as duas RPCs.
- [ ] **Step 7: Commit**: `feat: configurações do portal público e cor da marca`.

---

### Task 2: RPCs do visitante

**Files:**
- Create: `supabase/migrations/202611290008_portal_public.sql`, `supabase/tests/portal_public.sql`, `src/demo-portal.test.ts`
- Modify: `demo/transport.ts` (as quatro RPCs atendidas antes do `if (!profile)`, como `app_public_context`), `demo/fixtures.ts` (primeira aula do primeiro curso com `is_preview: true`), `docs/CONTRACT.md` (convenção do `anon`, RPCs e funções de serviço), `docs/api.md`

**Interfaces:**
- Consumes: colunas e `app_private.portal_open()` da Task 1.
- Produces:
  - `app_private.plain_text(p_html text, p_max integer) returns text` imutável: troca tags por espaço, decodifica `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;` e `&nbsp;`, junta espaços, apara e, se passar de `p_max`, corta em `p_max - 1` e acrescenta "…".
  - `app_private.course_rating` recriada a partir de `202611290005_rating_public.sql` com `m.demo = coalesce((select demo from public.profiles where id = p_actor), false)`; `app_private.course_testimonials(p_actor uuid, p_course_id uuid) returns jsonb` com a consulta de `app_course_testimonials` (mesmo `coalesce`), e `app_course_testimonials` recriada chamando-a, sem outra mudança.
  - `app_private.unlock_plans` recriada a partir de `202611290006` aceitando `p_actor is null` (visitante) no lugar da exigência de aluno.
  - `PortalCard = {slug, title, summary, cover_id, cover_focus, module_count, lesson_count, duration_seconds, rating}`, com `summary = plain_text(description, 160)`, `cover_id` = id do upload pronto da capa ou `null`, contagens e duração só do que está publicado e `rating = course_rating(null, id)`.
  - `app_portal_catalog(p_query text default '', p_page integer default 1, p_sort text default 'recent') returns jsonb` → `{title, subtitle, items: PortalCard[], total, page, page_size: 20}`; busca literal no título e na descrição, como `app_catalog_showcase`; ordens `recent` (`created_at desc`), `title` e `duration` (desc), sempre com `id` no desempate; validação e recusa iguais às de `app_catalog_showcase` sem os filtros.
  - `app_portal_course(p_slug text) returns jsonb` → `{course: PortalCard + {description, access_mode, unlock_plans: UnlockPlan[]}, modules: [{slug, title, sections: [{title, is_bonus, is_default, lessons: [{id, title, duration_seconds, type, preview}]}]}], testimonials: [{stars, comment, name}]}`; `unlock_plans = unlock_plans(null, true, access_mode, plan_ids)`, `testimonials = course_testimonials(null, id)`; outro caso recusa com "Curso indisponível.".
  - `app_portal_lesson(p_id uuid) returns jsonb` → `{lesson: {id, title, body, type, duration_seconds, has_media}, course: {slug, title}, module: {slug, title}}`, só para aula `is_preview` com a cadeia publicada em curso público; `has_media` quando `type` é `video` ou `audio` e há `video_id` ou `storage_path` com upload pronto; outro caso recusa com "Aula indisponível.".
  - `app_portal_sitemap() returns jsonb` → `{courses: [{slug, previews: [{module_slug, id}]}]}`, cursos por `created_at desc, id` e prévias na ordem do currículo.
  - As quatro com `grant execute ... to anon, authenticated` e comentário `anon-ok`.
  - `app_portal_cover(p_slug text, p_upload_id uuid) returns text` → caminho da capa no `icarus-private` quando o upload é o pronto da capa atual de um curso público, senão `null`.
  - `app_portal_media(p_lesson_id uuid) returns jsonb` → `{storage_path, video_id, provider, bucket: 'icarus-private', can_access: true}`, o mesmo formato de `app_media_access`, com as mesmas regras de `app_portal_lesson` e recusa "Arquivo não configurado ou upload pendente." sem mídia.
  - `app_portal_media_throttle(p_client_ip text) returns void` → `app_private.throttle(md5('portal-media-ip:' || trim(p_client_ip))::uuid, 'portal_media_ip', 30)` quando há IP e `app_private.throttle(md5('portal-media')::uuid, 'portal_media', 600)` sempre.
  - As três só para `service_role`.

- [ ] **Step 1: Teste que falha** (`supabase/tests/portal_public.sql`):
  - Desligado: as quatro RPCs como `anon` e `app_portal_media` como `service_role` recusam com "Portal indisponível.".
  - Ligado, `app_portal_catalog()` como `anon` traz só publicados sem `portal_hidden`; chaves do topo `{items,page,page_size,subtitle,title,total}` e do cartão `{cover_focus,cover_id,duration_seconds,lesson_count,module_count,rating,slug,summary,title}` (por `jsonb_object_keys`); `p_sort => 'progress'` recusa com "Filtro de cursos inválido.".
  - `app_portal_course`: rascunho, arquivado e escondido recusam com "Curso indisponível."; módulo, seção e aula em rascunho ficam fora; aula com chaves `{duration_seconds,id,preview,title,type}`; o DTO inteiro como texto não contém `video_id`, `storage_path`, `"body"`, `plan_ids` nem o slug de um plano que não libera o curso.
  - Planos: inativo e sem preço ficam fora; plano fora da lista entra só no curso que o tem em `plan_ids`; curso `subscribers` traz `[]`.
  - Nota: 4 avaliações de alunos dão `null` e a 5ª dá média; avaliação de autor `demo = true` não conta; só depoimentos marcados, com o nome "Ana S.".
  - `app_portal_lesson`: aula sem `is_preview`, prévia em curso escondido e prévia em seção em rascunho recusam com "Aula indisponível."; prévia publicada devolve `lesson` com `{body,duration_seconds,has_media,id,title,type}`.
  - `app_portal_sitemap` lista só cursos públicos e as prévias publicadas deles; esconder o curso tira ele da lista.
  - `app_portal_cover` devolve o caminho para o upload pronto da capa e `null` para upload pendente, de outro curso ou de curso escondido.
  - `app_portal_media` devolve `video_id` e `provider` da prévia e recusa aula fechada; `app_portal_media_throttle('203.0.113.7')` aceita 30 no minuto e recusa a 31ª; sem IP, a 601ª recusa.
  - `plain_text('<p>A &amp; B</p><p>C</p>', 160) = 'A & B C'`; um texto de 200 caracteres sai com 160, terminando em "…".
  - `has_function_privilege`: `anon` e `authenticated` executam as quatro; nenhum dos dois executa as três de serviço; `service_role` executa as três.
- [ ] **Step 2: Rodar e ver falhar** (`function public.app_portal_catalog does not exist`).
- [ ] **Step 3: Migration.**
- [ ] **Step 4: Aplicar e rodar este teste, todos os `supabase/tests/*.sql` (inclusive `rating_public.sql` e `plan_listed.sql`, sem mudança) e o instalador.** Expected: saída 0.
- [ ] **Step 5: Demo com teste** (`src/demo-portal.test.ts`, molde de `src/demo-ratings.test.ts`): desligado, `app_portal_catalog` recusa com "Portal indisponível."; ligado, lista os publicados sem `portal_hidden`, `cover_id` vem `null`, o DTO do curso não tem `body` e `app_portal_lesson` recusa aula fechada. `npx vitest run src/demo-portal.test.ts`. Expected: PASS.
- [ ] **Step 6: Contrato e `api.md`.** A convenção passa a dizer que `anon` executa só `app_public_context`, `app_certificate` e as quatro RPCs do portal; as três de serviço entram na lista "Funções service-only".
- [ ] **Step 7: Commit**: `feat: catálogo, curso e aula de prévia para visitante`.

---

### Task 3: Painel com cor da marca, aba Portal público e Esconder do portal público

**Files:**
- Create: `src/pages/admin-portal.tsx`, `src/admin-portal.test.tsx`
- Modify: `src/pages/admin.tsx` (`settingsTabs` ganha `["portal", "Portal público"]` depois de `modulos`; `AdminSettings` abre `AdminPortal`; editor do curso; rótulo da prévia), `src/pages/admin-brand.tsx`, `src/pages/admin-brand.css`, `src/api.ts` (tipo de `settings`), `src/pages/help-paths.ts` (`portal: "portal-publico"`), `src/pages/help-articles-team.ts`, `src/tour.tsx`, `src/admin-settings.test.tsx` (lista de abas)

**Interfaces:**
- Consumes: `app_admin_save_portal`, `app_admin_save_brand_color`, `app_bootstrap().settings.{brand_color, portal_enabled, portal_title, portal_subtitle}` e `whiteContrast` (Task 1).
- Produces:
  - `settings` em `src/api.ts` com `brand_color?: string`, `portal_enabled?: boolean`, `portal_title?: string`, `portal_subtitle?: string` (opcionais para instalação antiga).
  - `AdminPortal(): JSX.Element` em `SettingsSurface tab="portal"`, com `data-tour="admin-settings-portal"`:
    - interruptor "Portal público" no molde do `Action role="switch"` de `AdminModules`, descrição "Ligado, a página inicial passa a ser o catálogo aberto ao público, com a página de cada curso e as aulas de prévia. Desligado, a primeira tela continua sendo a de entrar." e status "Portal público ligado." ou "Portal público desligado.";
    - `Form` "Salvar topo do catálogo" com "Título do topo" (obrigatório, até 80) e "Frase do topo" (opcional, até 200), sucesso "Topo do catálogo salvo.";
    - o endereço `${location.origin}/sitemap.xml` em texto, o link "Abrir o portal" para `/` e a dica "Para ver como um visitante, abra o endereço numa janela anônima.";
    - `Notice` "Para o Google e as redes sociais verem as páginas, a instalação precisa encaminhar as rotas públicas para a Edge portal, como explica o guia de instalação.".
  - Seção "Cor da marca" em `BrandEditor`: amostras num `role="radiogroup"` (Preto `#000000`, Grafite `#1f2937`, Azul `#1d4ed8`, Verde `#047857`, Vermelho `#b91c1c`, Roxo `#6d28d9`), campo "Código da cor", `<input type="color">` rotulado "Escolher no seletor", prévia com "Aa" em branco sobre a cor, texto "Contraste do texto branco: 6,7:1" (uma casa, calculado por `whiteContrast`) e "Salvar cor". Formato ou contraste inválido mostra a recusa da seção Global e não chama o servidor.
  - Editor do curso: `<label className="check">` "Esconder do portal público" com a dica "O curso fica fora do catálogo aberto, do sitemap e das páginas públicas, e as prévias dele não abrem para visitantes. Para os membros nada muda."; o salvar manda `portal_hidden: check(data, "portal_hidden")`. A marcação da aula usa o rótulo da seção Global.
  - Artigo novo `portal-publico` ("Abrir os cursos ao público", categoria `configuracoes`): ligar e desligar, o que o visitante vê, topo do catálogo, Esconder do portal público, aulas de prévia, imagem de compartilhamento automática, sitemap e o aviso do trecho do servidor; `related` com `marca-da-plataforma`, `criar-curso` e `avaliacoes`. `marca-da-plataforma` ganha a cor da marca; `criar-curso`, a marcação e o novo sentido da prévia; `avaliacoes`, que com o portal ligado os depoimentos aparecem para qualquer visitante.
  - Tour: passo `admin-settings-portal` ("Abra os cursos ao público": ligar o interruptor, editar o título e a frase, usar Salvar topo do catálogo e marcar Esconder do portal público no editor do curso); o passo `admin-settings-brand` cita Cor da marca e o contraste mínimo.

- [ ] **Step 1: Testes que falham** (`src/admin-portal.test.tsx`, molde de `src/admin-settings.test.tsx`):
  - `?aba=portal` mostra o `switch` "Portal público" com `aria-checked="false"`; clicar manda `{p_enabled: true, p_title: null, p_subtitle: null}` a `app_admin_save_portal` e mostra "Portal público ligado.".
  - Salvar o topo com "Escola Exemplo" e "Cursos práticos" manda `{p_enabled: null, p_title: "Escola Exemplo", p_subtitle: "Cursos práticos"}` e mostra "Topo do catálogo salvo.".
  - Na aba `marca`, escolher "Azul" preenche "Código da cor" com `#1d4ed8` e mostra "Contraste do texto branco: 6,7:1"; digitar `#777777` mostra a frase do contraste e não chama o servidor; salvar `#1d4ed8` manda `{p_color: "#1d4ed8"}` e mostra "Cor da marca salva.".
  - O editor do curso mostra "Esconder do portal público" e o salvar manda `portal_hidden: true`.
  - `helpPathFor("/admin/configuracoes", "?aba=portal") === "/ajuda/portal-publico"`, e o artigo existe.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** telas, ajuda e tour.
- [ ] **Step 4: Rodar `npx vitest run src/admin-portal.test.tsx src/admin-settings.test.tsx src/admin-content.test.tsx src/admin-brand-logo.test.tsx src/help-content.test.ts`, `npm run typecheck` e conferir no navegador (demo, 360 e 1280 px, claro e escuro).** Expected: PASS.
- [ ] **Step 5: Commit**: `feat: painel do portal público, cor da marca e curso fora do portal`.

---

### Task 4: Mídia de prévia para visitante

**Files:**
- Modify: `supabase/functions/media/index.ts`, `supabase/functions/_shared/http.ts` (recebe `limitKey`), `supabase/functions/checkout/index.ts` (importa `limitKey` de `_shared`), `tests/integration/edge_test.ts`, `demo/transport.ts` (`kind=preview` antes do `if (!profile)`), `docs/CONTRACT.md` (entrada `media`), `docs/architecture.md` (linha da `media`)

**Interfaces:**
- Consumes: `app_portal_media_throttle(p_client_ip)` e `app_portal_media(p_lesson_id)` (Task 2).
- Produces: `media` aceita `POST {kind: "preview", id}` sem sessão e devolve `{url, expires_at, provider}` pelos mesmos ramos de YouTube, Bunny e Storage, com 120 s. O corpo é lido antes do ator; só `preview` dispensa `actor()`, usa `clients(d).admin` e chama primeiro `throttle(admin, "app_portal_media_throttle", { p_client_ip: ip && limitKey(ip) })`, com `ip` de `cf-connecting-ip`. As demais `kind` continuam exigindo sessão. `limitKey(ip: string): string` passa para `_shared/http.ts` sem mudar o resultado.

- [ ] **Step 1: Testes que falham** em `tests/integration/edge_test.ts`:
  - "media preview opens for a visitor without session": sem `authorization` e com `cf-connecting-ip: 203.0.113.7`, os pedidos têm `app_portal_media_throttle` com `{p_client_ip: "203.0.113.7"}` e `app_portal_media` com `{p_lesson_id: id}`, nenhum `/auth/v1/user`, e a resposta traz a URL `https://www.youtube-nocookie.com/embed/<id>?rel=0&enablejsapi=1`.
  - IPv6 manda o mesmo valor que `limitKey` devolve; recusa do limite vira 429 `RATE_LIMITED`; caminho no Storage assina em `icarus-private` por 120 s.
  - `{kind: "lesson"}` sem sessão continua 401.
- [ ] **Step 2: Rodar `node scripts/test-integrations.mjs` e ver falhar.**
- [ ] **Step 3: Implementar** a Edge e a demo (portal ligado e prévia de curso público devolvem o vídeo da demo; o resto, "Aula indisponível.").
- [ ] **Step 4: Rodar `node scripts/test-integrations.mjs` e `npm run typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit**: `feat: mídia da aula de prévia para visitante, com limite`.

---

### Task 5: Imagem de compartilhamento

**Files:**
- Create: `supabase/functions/portal/share.ts`, `tests/integration/portal_share_test.ts`, `public/brand/Inter-Regular.ttf`, `public/brand/Inter-SemiBold.ttf`
- Modify: `scripts/test-integrations.mjs` (arquivo novo na lista padrão e `--allow-read=index.html,public/brand`), `THIRD_PARTY_NOTICES.md`

**Interfaces:**
- Produces, em `share.ts`:
  - `type ShareCard = { name: string; title: string; description: string; facts: string[]; color: string; logo: { type: "image/png" | "image/svg+xml"; bytes: Uint8Array } | null }`.
  - `shareFacts(input: { course_count?: number; lesson_count?: number; duration_seconds?: number; rating?: { average: number; count: number } | null }): string[]`, nos formatos do catálogo: `["12 aulas", "3 h 20 min", "Nota 4,8 · 23 avaliações"]`, `["1 aula"]`, `["8 cursos"]`; zero aula ou duração zero saem da lista.
  - `shareLines(text: string, perLine: number, lines: number): string[]`: quebra só em espaço, a última linha termina em "…" quando corta, palavra maior que a linha é cortada com "…", texto vazio dá `[]`.
  - `shareVersion(card: ShareCard, logoPath: string | null): Promise<string>`: 16 primeiros dígitos do SHA-256 de `JSON.stringify({ v: 1, name, title, description, facts, color, logoPath })`.
  - `shareSvg(card: ShareCard): string`, 1200 × 630, texto `#ffffff` escapado para XML: logo em caixa de 240 × 64 em (80, 72) por `<image href="data:<tipo>;base64,...">` ou o nome em SemiBold 36 px; título SemiBold 64 px, `shareLines(title, 26, 3)`, primeira linha em y 250 e 78 px entre linhas; descrição Regular 30 px, `shareLines(description, 60, 1)`, 64 px abaixo da última linha do título, omitida quando vazia; números Regular 28 px unidos por "  ·  " em y 556.
  - `shareFonts(d: Dependencies, base: URL): Promise<Uint8Array[]>`: busca `/brand/Inter-Regular.ttf` e `/brand/Inter-SemiBold.ttf` relativos a `base`, guarda em memória; falha vira `HttpError(503, "SERVICE_UNAVAILABLE", ...)`.
  - `renderShare(card: ShareCard, fonts: Uint8Array[]): Promise<Uint8Array>`: `Resvg.async(svg, { fitTo: { mode: "width", value: 1200 }, font: { fontBuffers: fonts, loadSystemFonts: false, defaultFontFamily: "Inter" } })`, `asPng()` e `free()` como em `upload/svg.ts`.
  - `shareLogo(admin: SupabaseClient, path: string | null): Promise<ShareCard["logo"]>`: só `logo/dark-<uuid>.svg` ou `.png`, baixado de `icarus-brand`; WebP, nulo ou falha dão `null` (vale o nome).
  - `shareImage(d: Dependencies, admin: SupabaseClient, key: string, version: string, card: ShareCard, base: URL): Promise<Uint8Array>`: baixa `share/<key>-<version>.png` de `icarus-brand`; sem objeto, gera, envia com `contentType: "image/png"`, `cacheControl: "31536000"` e `upsert: false` (conflito de envio simultâneo é ignorado), remove os outros `share/<key>-*` e devolve os bytes. `key` é `catalogo` ou `curso-<slug>`; um comentário `shortcut:` registra que renomear o curso deixa a imagem antiga no bucket.
- Fontes: `extras/ttf/Inter-Regular.ttf` e `extras/ttf/Inter-SemiBold.ttf` do `Inter-4.1.zip` da release oficial `rsms/inter` v4.1, sem modificação, com o SHA-256 dos dois em `THIRD_PARTY_NOTICES.md` junto da Inter que já está lá (OFL 1.1).

- [ ] **Step 1: Testes que falham** (`tests/integration/portal_share_test.ts`, fetch falso que serve as fontes lidas de `public/brand`):
  - `shareLines("Um título muito longo " .repeat(6), 26, 3)` tem 3 linhas de até 26 caracteres, nenhuma vazia, a última terminando em "…"; `shareLines("", 60, 1)` é `[]`.
  - `shareFacts({ lesson_count: 12, duration_seconds: 12000, rating: { average: 4.8, count: 23 } })` é `["12 aulas", "3 h 20 min", "Nota 4,8 · 23 avaliações"]`; `rating: null` tira a nota.
  - `shareSvg` com título `A & B <c> "d"` contém `A &amp; B &lt;c&gt; &quot;d&quot;`; sem logo contém o nome; com logo SVG contém `data:image/svg+xml;base64,`; descrição vazia não gera elemento de descrição.
  - `renderShare` devolve PNG de 1200 × 630 (`imageSize` de `_shared/files.ts`), e o PNG com título vazio difere do PNG com título (prova que a fonte foi usada).
  - `shareVersion` é igual para o mesmo cartão e muda com título, cor, números ou caminho da logo.
  - `shareLogo` com `logo/dark-<uuid>.webp` devolve `null` sem baixar nada.
  - `shareImage` com o objeto já guardado não envia nada; sem ele, envia `share/curso-estrategia-<versao>.png` e remove `share/curso-estrategia-0000000000000000.png`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Baixar as fontes, implementar `share.ts` e atualizar os avisos de terceiros.**
- [ ] **Step 4: Rodar `node scripts/test-integrations.mjs`.** Expected: PASS. Abrir o PNG de um cartão de exemplo e conferir o encaixe a olho.
- [ ] **Step 5: Commit**: `feat: imagem de compartilhamento do portal gerada na Edge`.

---

### Task 6: Edge `portal` com o HTML das páginas públicas, sitemap, robots e capas

**Files:**
- Create: `supabase/functions/portal/index.ts`, `supabase/functions/portal/html.ts`, `tests/integration/portal_edge_test.ts`
- Modify: `supabase/config.toml` (`[functions.portal]` com `verify_jwt = false`), `scripts/test-integrations.mjs` (arquivo na lista e `PORTAL_SHELL_URL` em `envNames`), `docs/operations.md` (seção nova "Portal público no servidor web", `PORTAL_SHELL_URL` em Edge Functions e secrets, a `portal` no parágrafo do `verify_jwt`), `docs/CONTRACT.md` (Edge `portal`), `docs/architecture.md` (tabela das Edge Functions, agora dez, e variável)

**Interfaces:**
- Consumes: as quatro RPCs (Task 2) pelo cliente sem sessão `clients(d).user`; `app_public_context` (Task 1); `app_portal_cover` por `clients(d).admin`; `shareFacts`, `shareVersion`, `shareLogo`, `shareFonts`, `shareImage` (Task 5).
- Produces:
  - `createHandler(d: Dependencies = defaults): (req: Request) => Promise<Response>`, com `if (import.meta.main) Deno.serve(handler)`; aceita GET e HEAD (HEAD sem corpo), o resto 405.
  - `publicPath(url: URL): string` tira `/functions/v1/portal` ou `/portal` do início; vazio vira `/`.
  - Rotas (slug `[a-z0-9]+(-[a-z0-9]+)*`, id UUID, versão `[0-9a-f]{16}`): `/` (catálogo, lendo `q` até 200, `ordem` em `recent|title|duration` e `page` de 1 a 100.000 com os mesmos padrões do React), `/cursos/<curso>` (barra final aceita), `/cursos/<curso>/<modulo>/~<id>` (301 para o endereço canônico quando o curso ou o módulo do DTO têm outro slug), `/sitemap.xml`, `/robots.txt`, `/portal-arquivos/capa/<curso>/<upload>`, `/portal-arquivos/imagem/catalogo/<versao>.png`, `/portal-arquivos/imagem/curso/<curso>/<versao>.png`; qualquer outra é o shell com status 404.
  - `loadShell(d: Dependencies): Promise<string>`: `PORTAL_SHELL_URL` ou `${appOrigin(env)}/index.html`, `redirect: "manual"`, 5 s, revalida com `If-None-Match` (304 reaproveita a cópia em memória); exige 200, o marcador `<div id="root"></div>` e o `meta robots` com `noindex,nofollow` (com ou sem `/` no fim, como o build gerar); senão `HttpError(503, ...)`.
  - RPCs por rota: catálogo `app_portal_catalog`; curso `app_portal_course`; aula `app_portal_lesson` e depois `app_portal_course` do curso do DTO (para a imagem e a trilha); `sitemap.xml` e `robots.txt` `app_portal_sitemap`; as páginas também `app_public_context`.
  - Recusa "Portal indisponível." da RPC da página: o shell sem alteração, status 200 (HTML) ou 404 (arquivos, sitemap e robots). "Curso indisponível." ou "Aula indisponível.": shell com status 404. Outro erro: 503.
  - Em `html.ts`: `escapeHtml(value: string): string`; `jsonScript(value: unknown): string` (troca `<` por `\u003c`); `plainParagraphs(html: string): string[]` (tags fora, as seis entidades decodificadas); `type PortalPage = { status: number; title: string; description: string; canonical: string; image: { url: string; alt: string }; jsonLd: object; body: string; queries: [unknown[], unknown][]; index: boolean }`; `injectPage(shell: string, page: PortalPage): string`; `catalogPage`, `coursePage` e `lessonPage(ctx, data, origin, imageUrl): PortalPage`; `sitemapXml(origin, data): string`; `robotsTxt(origin): string`.
  - `injectPage` troca o `<title>`, a `meta description` e o robots (`index,follow`, ou `noindex,follow` no catálogo com busca, ordem ou página), acrescenta antes de `</head>` o `canonical`, `og:type` (`website`), `og:site_name`, `og:locale` (`pt_BR`), `og:title`, `og:description`, `og:url`, `og:image` com `:width` 1200, `:height` 630 e `:alt`, `twitter:card` (`summary_large_image`), `twitter:title`, `twitter:description`, `twitter:image` e o `<script type="application/ld+json">`, e troca `<div id="root"></div>` por `<div id="portal-static" class="public-layout portal">…</div><div id="root"></div><script type="application/json" id="portal-data">{"queries":[...]}</script>`. Canônico do catálogo é sempre `${origin}/`.
  - `queries` traz `[["app_public_context", {}], contexto]` e a da página com a chave exata do `useRpc` do React: `["app_portal_catalog", {p_query, p_page, p_sort}]`, `["app_portal_course", {p_slug}]` ou `["app_portal_lesson", {p_id}]`.
  - Títulos: `"<título do topo> · <nome>"`, `"<curso> · <nome>"` e `"<aula> · <curso> · <nome>"`. Descrições até 160 caracteres: a frase do topo ou "Cursos de <nome>."; o `summary` ou "Curso de <nome>."; o texto da aula ou "Aula de prévia do curso <curso>.".
  - Dados estruturados: catálogo `ItemList` com `ListItem` (`position`, `url`) dos cursos da página; curso `Course` com `name`, `description`, `url`, `image`, `inLanguage: "pt-BR"`, `provider` (`Organization` com o nome e `${origin}/`), `hasCourseInstance` (`courseMode: "Online"` e `courseWorkload` ISO 8601, como `PT3H20M`, só com duração), `aggregateRating` (`ratingValue`, `ratingCount`, `bestRating: 5`, `worstRating: 1`) só com nota e `offers` (`category: "Paid"`, `price` com duas casas e ponto, `priceCurrency: "BRL"`, `url` do checkout do plano) só com `unlock_plans`; aula `BreadcrumbList` com o portal, o curso e a aula.
  - Contrato de marcação, o mesmo das Tasks 7 e 8: cabeçalho `header.public-top.portal-top` com `a.portal-brand` (para `/`, logo clara ou nome) e `nav.portal-actions` com "Entrar" (`/entrar?returnTo=<caminho em /app>`) e "Criar conta" (`/cadastro?returnTo=...`, só com `registration_enabled`); `main#main.public-main.portal-main`; rodapé com "Termos de uso" e "Privacidade".
    - Catálogo: `section.portal-hero` (`h1` e a frase, se houver); `form.portal-tools[role=search][action="/"][method=get]` com `q` ("Buscar cursos"), `ordem` ("Ordenar cursos": Mais recentes, Ordem alfabética, Carga horária) e "Buscar"; `ul.portal-grid > li.portal-card` com um link para `/cursos/<slug>` envolvendo a capa (`img.portal-cover` com `object-position` do foco, ou `span.portal-cover.portal-cover-type` com o título) e o `h2`, mais `p.portal-meta` ("2 módulos · 12 aulas · 3 h 20 min"), `p.portal-rating` (estrela `aria-hidden` com "4,8 · 23 avaliações" e `sr-only` "Nota 4,8 de 5, 23 avaliações") e `p.portal-summary`; `nav.portal-pager` com "Página anterior" e "Próxima página" quando `total > 20`; vazio com "Nenhum curso publicado no portal." ou, com busca, "Nenhum curso corresponde à busca.".
    - Curso: `article.portal-course > header.portal-hero` (capa, `h1`, nota, `div.portal-description` com os parágrafos, `p.portal-meta`, `p.portal-cta` com "Assistir à prévia" para a primeira prévia do currículo); `section.portal-plans` ("Planos que liberam este curso", um item por plano com nome, meses e preço, e "Comprar este curso" ou "Comprar" para `/checkout?plano=<slug>`; em `subscribers`, "Este curso faz parte da assinatura da plataforma." e "Ver planos" para `/checkout`; em `members`, "Este curso é liberado para quem tem conta." e "Criar conta"); `section.portal-syllabus` ("Conteúdo do curso", `h3` por módulo, `h4` por seção que não é a padrão, `ol > li > a` com título, "N min" e `span.portal-lesson-state` "Prévia" ou "Fechada"; prévia vai ao endereço público, fechada a `/entrar?returnTo=` com o caminho `/app/cursos/<curso>/<modulo>/~<id>`); `section.portal-testimonials` ("O que dizem os alunos", `figure > blockquote + figcaption`) quando houver.
    - Aula: `article.portal-lesson` com `p.portal-trail` (link para o curso), `h1`, `div.portal-player` vazio quando `has_media`, `div.portal-description` e `aside.portal-signup` ("Continue o curso", "Crie sua conta ou entre para assistir às aulas fechadas.", "Criar conta" e "Ver o curso").
  - Imagens: `og:image` é `${origin}/portal-arquivos/imagem/catalogo/<versao>.png` ou `.../curso/<slug>/<versao>.png` (a aula usa a do curso), com o cartão montado de `app_public_context` (`name`, `brand_color`, `logo_dark`) e do DTO (título do topo, frase e `total`; ou título, `summary`, `lesson_count`, `duration_seconds` e `rating`). Na rota da imagem, versão diferente da atual responde 302 para a atual; a atual responde os bytes de `shareImage`; curso indisponível ou portal desligado, 404 sem tocar no Storage.
  - Capa: `app_portal_cover(slug, upload)` nulo dá 404; com caminho, baixa de `icarus-private` e responde com o tipo pela extensão (`webp`, `png`, `jpg`/`jpeg`).
  - Cabeçalhos: HTML `text/html; charset=utf-8` e `Cache-Control: no-cache`; sitemap `application/xml; charset=utf-8`; robots `text/plain; charset=utf-8`; imagem e capa `public, max-age=31536000, immutable`.
  - `robots.txt` com o portal ligado: `User-agent: *`, `Allow: /`, `Disallow: /app/`, `Disallow: /admin/` e `Sitemap: <origem>/sitemap.xml`, uma por linha. `sitemap.xml` com `<loc>` de `/`, de cada curso e de cada prévia, escapados.

- [ ] **Step 1: Testes que falham** (`tests/integration/portal_edge_test.ts`, fetch falso no molde de `edge_test.ts`, shell lido de `index.html` do repositório):
  - Catálogo: 200, `<title>Cursos · Escola</title>`, `content="index,follow"`, `<link rel="canonical" href="http://127.0.0.1:8088/"/>`, `og:image` com `/portal-arquivos/imagem/catalogo/`, `"@type":"ItemList"`, `id="portal-static"`, link `/cursos/estrategia` e a ilha com `["app_portal_catalog",{"p_query":"","p_page":1,"p_sort":"recent"}]`; sem `noindex`. Com `?q=x`, `noindex,follow` e o mesmo canônico.
  - Curso: `Course` com `"price":"97.00"`, `"priceCurrency":"BRL"` e `aggregateRating`; `twitter:card` `summary_large_image`; a prévia leva ao endereço público e a aula fechada a `/entrar?returnTo=%2Fapp%2Fcursos%2Festrategia%2Fmodulo-1%2F~<id>`. Mudar o título no DTO muda a versão do `og:image`.
  - Aula com slug de módulo antigo responde 301 com `Location` canônico.
  - Desligado: `/` e `/cursos/estrategia` devolvem o shell igual byte a byte, com status 200; `sitemap.xml`, `robots.txt` e a imagem, 404.
  - Curso indisponível: 404, com `noindex,nofollow` e sem `portal-static`; a imagem dele, 404 sem pedido ao Storage.
  - Título `</script><script>alert(1)</script> & "x"`: o HTML não contém `<script>alert(1)`, a ilha e o JSON-LD trazem `\u003c/script`, e o `h1` sai escapado.
  - `sitemap.xml` e `robots.txt` com o conteúdo acima.
  - Shell com 500, com 301 ou sem `<div id="root"></div>` responde 503 e não segue o redirecionamento; o segundo pedido manda `If-None-Match` e, com 304, usa a cópia.
  - Capa nula dá 404; capa `.webp` responde `image/webp` com cache imutável.
  - `POST` dá 405; `HEAD /` dá 200 sem corpo.
- [ ] **Step 2: Rodar `node scripts/test-integrations.mjs` e ver falhar.**
- [ ] **Step 3: Implementar** `index.ts`, `html.ts` e o `config.toml`.
- [ ] **Step 4: Rodar `node scripts/test-integrations.mjs` e `npm run typecheck`.** Expected: PASS.
- [ ] **Step 5: Documentar o servidor web.** Em `docs/operations.md`, depois de "Cabeçalhos do frontend hospedado", a seção "Portal público no servidor web" com o bloco abaixo (o fallback da aplicação precisa ficar no seu próprio `handle`, depois dos dois do portal, senão o `try_files` reescreve `/cursos/...` antes), a explicação de que o Supabase hospedado entrega HTML de Edge como texto puro no domínio dele, por isso o Caddy fixa o `Content-Type`, e a conferência com `caddy validate`, `curl -sI https://dominio/` (200, `text/html; charset=utf-8`, uma só CSP), `curl -sI https://dominio/index.html` (200 sem redirecionamento) e `curl -s https://dominio/ | grep -c portal-static` (1 com o portal ligado, 0 desligado). Numa instalação Docker, a origem é a da API local.

```caddyfile
dominio.com.br {
    root * /srv/icarus/dist
    header {
        # cabeçalhos da seção anterior
    }
    @portal_html path / /cursos/*
    @portal_files path /sitemap.xml /robots.txt /portal-arquivos/*
    handle @portal_html {
        reverse_proxy https://projeto.supabase.co {
            rewrite /functions/v1/portal{uri}
            header_up Host {upstream_hostport}
            header_down Content-Type "text/html; charset=utf-8"
            header_down -Content-Security-Policy
            @falha status 5xx
            handle_response @falha {
                root * /srv/icarus/dist
                rewrite * /index.html
                file_server
            }
        }
    }
    handle @portal_files {
        reverse_proxy https://projeto.supabase.co {
            rewrite /functions/v1/portal{uri}
            header_up Host {upstream_hostport}
            header_down -Content-Security-Policy
        }
    }
    handle {
        try_files {path} /index.html
        file_server
    }
}
```

- [ ] **Step 6: Contrato e mapa técnico** (rotas, respostas com o portal desligado, `PORTAL_SHELL_URL` opcional), commit: `feat: Edge portal com HTML público, sitemap, robots e capas`.

---

### Task 7: Catálogo do visitante, rotas públicas e troca sem piscar

**Files:**
- Create: `src/pages/portal.tsx`, `src/portal-data.ts`, `src/portal.css`, `src/course-format.ts`, `src/portal.test.tsx`
- Modify: `src/main.tsx` (semeia o cache antes do `render`, importa `./portal.css`, rotas), `src/pages/access.tsx` (`PublicFrame`), `src/pages/catalog.tsx` (usa `course-format.ts`), `src/api.ts` (tipos do portal), `vite.config.ts` (proxy opcional)

**Interfaces:**
- Consumes: DTOs da Task 2, contrato de marcação e formato da ilha da Task 6.
- Produces:
  - Tipos em `src/api.ts`: `PortalCard`, `PortalCatalog`, `PortalCourseDetail`, `PortalLessonDetail`, com os campos da Task 2.
  - `src/course-format.ts`: `lessonCount(count: number): string`, `courseDuration(seconds: number): string` e `ratingText(rating: { average: number; count: number }): { visible: string; spoken: string }`, as mesmas saídas de hoje do `catalog.tsx` ("12 aulas", "3 h 20 min", "4,8 · 23 avaliações", "Nota 4,8 de 5, 23 avaliações"); `catalog.tsx` passa a importá-las.
  - `src/portal-data.ts`: `seedPortalData(doc: Document, client: QueryClient): void` lê `#portal-data` e só aceita chaves cujo primeiro item é `app_public_context`, `app_portal_catalog`, `app_portal_course` ou `app_portal_lesson` (JSON inválido não faz nada); `dropPortalStatic(doc: Document = document): void` remove `#portal-static` e `#portal-data`; `publicCoursePath(slug: string): string`; `publicLessonPath(course: string, module: string, id: string): string` (`/cursos/<c>/<m>/~<id>`, com `encodeURIComponent`); `memberPath(pathname: string): string` (`/` → `/app/cursos`, `/cursos/...` → `/app/cursos/...`).
  - `PublicFrame({ children, portal }: { children: ReactNode; portal?: { returnTo: string } })`: com `portal`, a marca leva a `/`, o cabeçalho mostra "Entrar" e "Criar conta" (este só com `registration_enabled`) no lugar da Central de ajuda e o `main` ganha `portal-main`; sem `portal`, nada muda.
  - `PortalRoute<T>({ name, args, children }: { name: string; args: Record<string, unknown>; children: (data: T) => ReactNode }): JSX.Element`: dentro de `PublicFrame portal={{ returnTo: memberPath(pathname) }}`; com sessão, `<Navigate replace to={memberPath(pathname) + search} />`; erro "Portal indisponível." faz o mesmo; outro erro mostra "Página não encontrada" e o link "Ver todos os cursos" para `/`; enquanto a sessão carrega, trata como visitante; chama `dropPortalStatic()` num `useLayoutEffect` sempre que sai do estado pendente e ao desmontar.
  - `PortalHome()` em `src/pages/portal.tsx`: `useRpc("app_portal_catalog", { p_query, p_page, p_sort })` com `q`, `ordem` e `page` da URL, na marcação do catálogo da Task 6, `Search` do DS e `select` no lugar do formulário GET, `Pager` quando `total > 20`. Capa por `<img src="/portal-arquivos/capa/<slug>/<cover_id>">` que, com erro de carga, troca pela capa tipográfica.
  - Rota `/` → `PortalHome` em `main.tsx`, com `lazy` como as outras, no lugar do `Navigate` para `/app/cursos`. A Task 8 acrescenta `/cursos/:curso` e `/cursos/:curso/:modulo/:aula`.
  - `src/portal.css`, global: as classes `portal-*` do contrato e `body:has(#portal-static) > #root { display: none; }`, para o conteúdo estático ficar visível até a página React montar.
  - `vite.config.ts`: só com `ICARUS_PORTAL_EDGE` definido, `server.proxy` encaminha `^/(\?|$)`, `^/cursos/`, `^/(sitemap\.xml|robots\.txt)$` e `^/portal-arquivos/` para essa origem, para o QA local de ponta a ponta.

- [ ] **Step 1: Testes que falham** (`src/portal.test.tsx`):
  - `seedPortalData` grava a chave de `app_portal_catalog`, ignora a chave `["app_bootstrap"]` e JSON inválido.
  - Sem sessão, `/` mostra o `h1` do título do topo, a frase, cartões com link para `/cursos/<slug>` e "Entrar" com `href="/entrar?returnTo=%2Fapp%2Fcursos"`; "Criar conta" só com `registration_enabled`; buscar "estr" chama `app_portal_catalog` com `p_query: "estr"`; não há filtros de andamento.
  - Com `#portal-static` no documento e o cache semeado, o primeiro `render` já mostra o catálogo, sem chamar `app_portal_catalog`, e o `#portal-static` sai.
  - Recusa "Portal indisponível." leva a `/app/cursos`; com sessão, `/` leva a `/app/cursos`, e `memberPath("/cursos/a/b/~id") === "/app/cursos/a/b/~id"`.
  - `catalog.test.tsx` segue passando com `course-format.ts`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar `npx vitest run src/portal.test.tsx src/catalog.test.tsx src/login.test.tsx src/route-focus.test.tsx`, `npm run typecheck` e conferir no navegador com a Edge local (seção "Como rodar as verificações") a 360 e 1280 px: o conteúdo estático dá lugar ao React sem quadro em branco.** Expected: PASS.
- [ ] **Step 5: Commit**: `feat: catálogo do visitante como página inicial com o portal ligado`.

---

### Task 8: Página pública do curso, aula de prévia e aviso de depoimento

**Files:**
- Create: `src/rich-content.tsx`, `src/portal-course.test.tsx`
- Modify: `src/pages/portal.tsx` (`PortalCourse`, `PortalLesson`), `src/portal.css`, `src/rich.tsx` (reexporta `sanitizeRich` e `RichContent` de `rich-content.tsx`), `src/pages/catalog.tsx` (importa de `rich-content.tsx`), `src/main.tsx` (rotas `/cursos/:curso` e `/cursos/:curso/:modulo/:aula`), `src/rating.tsx`, `src/rating.test.tsx`, `src/pages/learning.tsx` (`CourseRating`), `src/pages/rating-invite.tsx`, `src/pages/help-articles-member.ts` (artigo `cursos`)

**Interfaces:**
- Consumes: `PortalRoute`, `publicLessonPath`, `memberPath`, `course-format.ts` e tipos (Task 7); `media` com `kind=preview` (Task 4); DTOs da Task 2.
- Produces:
  - `src/rich-content.tsx` com `sanitizeRich` e `RichContent` (só DOMPurify), para a página pública não carregar o TipTap.
  - `PortalCourse()`: `PortalRoute name="app_portal_course" args={{ p_slug }}` na marcação de curso da Task 6, com `RichContent` na descrição, `PlanCard` de `src/plan-price.tsx` nos planos, `Stars` de `src/rating.tsx` nos depoimentos e ícones `Play` e `Lock` (este com `aria-label="Aula fechada"`) no currículo.
  - `PortalLesson()`: `aula` precisa começar com `~`, senão "Página não encontrada"; `PortalRoute name="app_portal_lesson" args={{ p_id }}`; com `has_media`, `useQuery(["media", "preview", id])` chama `edge("media", { kind: "preview", id })` (`staleTime: 0`, `gcTime: 0`) e mostra `iframe` para `youtube` e `bunny` (com o mesmo `allow` e `referrerPolicy` da aula do membro), `<video controls playsInline>` ou `<audio controls>` para `supabase`, e erro com `errorMessage` e "Tentar de novo"; sem comentários, notas, materiais, progresso nem avaliação.
  - `RatingForm` com `testimonialNotice?: boolean | "public"`: `"public"` mostra o aviso público da seção Global, `true` o de hoje. `CourseRating` e `RatingInvite` passam `"public"` quando `useBootstrap().data?.settings.portal_enabled`.
  - Artigo `cursos`: a página pública de cada curso, o link que funciona para quem tem conta e o aviso de depoimento.

- [ ] **Step 1: Testes que falham** (`src/portal-course.test.tsx` e `src/rating.test.tsx`):
  - `/cursos/estrategia` sem sessão mostra o `h1`, "Nota 4,8 de 5, 23 avaliações", "Assistir à prévia" com `href="/cursos/estrategia/modulo-1/~<previa>"`, a aula fechada com `href="/entrar?returnTo=%2Fapp%2Fcursos%2Festrategia%2Fmodulo-1%2F~<fechada>"` e `internalPath` desse destino o devolve igual; um plano mostra "Comprar este curso" para `/checkout?plano=<slug>`; dois mostram "Comprar" em cada cartão; curso `subscribers` mostra "Ver planos" para `/checkout`; "O que dizem os alunos" com os depoimentos.
  - Com sessão, `/cursos/estrategia` leva a `/app/cursos/estrategia` e a aula pública leva a `/app/cursos/estrategia/modulo-1/~<previa>`.
  - Aula de vídeo chama `edge("media", { kind: "preview", id })` e mostra o `iframe` do YouTube; aula de texto mostra o corpo sem o `<script>` da fixture; não há abas de comentários, notas nem materiais; "Continue o curso" com "Criar conta" e "Ver o curso".
  - `RatingForm` com `testimonialNotice="public"` mostra o aviso público; com `true`, o de hoje.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar `npx vitest run src/portal-course.test.tsx src/portal.test.tsx src/rating.test.tsx src/rating-invite.test.tsx src/course-rating.test.tsx src/catalog.test.tsx src/help-content.test.ts`, `npm test`, `npm run typecheck` e conferir no navegador (visitante a 360 e 1280 px; aula fechada leva a entrar e volta à aula).** Expected: PASS.
- [ ] **Step 5: Commit**: `feat: página pública do curso e aula de prévia para visitante`.

---

### Task 9: Versão 2.17.0, verificação completa e PR

**Files:** `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/operations.md` (tabela e parágrafo de atualização), `docs/superpowers/plans/2026-11-29-portal-publico-verificacao.md`

- [ ] **Step 1: Notas e guia.** `CHANGELOG.md` com "2.17.0 · <data>", uma linha por mudança visível (portal e páginas públicas, imagem de compartilhamento, sitemap e robots, cor da marca, **Esconder do portal público**, depoimentos públicos com o aviso novo) e o parágrafo de atualização: aplicar as migrations `202611290007` e `202611290008`, publicar as Edge Functions `media` e `portal` (nova, com `verify_jwt = false`) desta revisão e então o frontend. Nada muda até um admin ligar o **Portal público**; para o Google e as redes verem as páginas, acrescentar antes o trecho de "Portal público no servidor web". Em `operations.md`, a linha da 2.16.0 (histórico até `202611290006`, aplicar `202611290007` e `202611290008`), as linhas anteriores estendidas até `202611290008` e o parágrafo "Na atualização da 2.16.0 para a 2.17.0" com o que cada migration cria.
- [ ] **Step 2: Versão** `2.17.0` em `package.json` e `package-lock.json` (`npm version 2.17.0 --no-git-tag-version`).
- [ ] **Step 3: Verificação local completa**, cada uma com saída 0: `npm run typecheck`; `npm test`; `node scripts/test-integrations.mjs`; `node --test scripts/clean-install.test.mjs scripts/local.test.mjs`; `db reset` limpo com as 75 migrations, de `202611230001` a `202611290008`, e todos os `supabase/tests/*.sql`; `npm run build` e `npm run build:demo` (só os avisos conhecidos do `qpdf.js`); `grep -c '<div id="root"></div>' dist/index.html` e `grep -c 'content="noindex,nofollow"' dist/index.html` iguais a 1; `git diff origin/main --stat -- supabase/functions` só com `media`, `portal`, `_shared/http.ts` e `checkout`; Edge local e `curl` pela stack, como em "Como rodar as verificações".
- [ ] **Step 4: Navegador real**, com portal ligado e desligado:
  - Visitante a 360 e 1280 px, tema claro: catálogo com busca e ordem, página do curso, aula de prévia tocando, aula fechada indo para entrar e, depois do login, de volta à aula, **Comprar** abrindo o checkout do plano; vários quadros da troca do estático para o React, sem quadro em branco nem salto de layout grande.
  - Membro e admin a 360 e 1280 px, claro e escuro: link público levando à página completa, aviso de depoimento público, aba **Portal público**, **Cor da marca** e **Esconder do portal público**.
  - HTML sem JavaScript como o Google vê: `curl -A Googlebot` do catálogo, de um curso e de uma prévia (título, descrição, `canonical`, Open Graph, Twitter, JSON-LD válido e `h1` visível) e a mesma página com `Emulation.setScriptExecutionDisabled`; imagem de compartilhamento aberta em 1200 × 630; portal desligado devolvendo o `index.html` de hoje.
  - Validador de Open Graph e Teste de pesquisa aprimorada do Google só numa instalação de ensaio publicada com o trecho do Caddy; sem URL pública, registrar como pendente, sem declarar aprovado.
- [ ] **Step 5: Registro da verificação** (molde de `2026-11-28-avaliacoes-verificacao.md`): comandos e saídas, contagem de asserções por arquivo SQL novo, capturas e o inventário para a readaptação com prefixo `ica_`: colunas novas (`installation_brand.brand_color`, `portal_enabled`, `portal_title`, `portal_subtitle`; `courses.portal_hidden`), funções novas (`app_admin_save_brand_color`, `app_admin_save_portal`, as quatro `app_portal_*` de visitante, as três de serviço, `app_private.white_contrast`, `portal_open`, `plain_text`, `course_testimonials`), funções recriadas (`app_public_context`, `app_bootstrap`, `app_admin_save`, `app_admin_audit`, `app_course_testimonials`, `app_private.course_rating`, `app_private.unlock_plans`), Edge nova `portal` e alterada `media`, prefixo `share/` no bucket `icarus-brand` e os limites `portal_media_ip` e `portal_media`.
- [ ] **Step 6: Revisão final independente do branch e uma rodada de correção.** Antes do PR, estimar checks e minutos de CI pela regra de economia de CI e consolidar tudo num PR só.
- [ ] **Step 7: Commit** `chore: Icarus 2.17.0`, push do branch e PR sem merge.
