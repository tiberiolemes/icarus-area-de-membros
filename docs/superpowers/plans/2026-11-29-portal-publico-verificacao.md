# Verificação da 2.17.0

Registro da Task 9 do plano [2026-11-29-portal-publico.md](2026-11-29-portal-publico.md), feito em 29/nov/2026 sobre o branch com as tarefas 1 a 8 integradas (`2505b22`), já com a versão 2.17.0, o CHANGELOG e o guia de operação atualizados. O contrato, a arquitetura e a ajuda foram atualizados em cada tarefa. A revisão final independente e a rodada de correção vêm depois deste registro.

## Comandos e resultados

Rodados em sequência. Todos saíram com código 0.

| Passo | Comando | Resultado |
| --- | --- | --- |
| Tipos | `npm run typecheck` | Sem erros |
| Telas | `npm test` | 83 arquivos e 778 testes passaram (eram 78 e 734 na 2.16.0) |
| Edge Functions | `node scripts/test-integrations.mjs` | 133 testes passaram e nenhum falhou (Deno 2.9.8) |
| Instalador | `node --test scripts/clean-install.test.mjs scripts/local.test.mjs` | 23 testes passaram |
| Instalação limpa do banco | `SUPABASE_PROFILE=supabase supabase --workdir <cópia> db reset --db-url postgresql://postgres:postgres@127.0.0.1:58742/postgres` | 75 migrations aplicadas em ordem, de `202611230001` a `202611290008`, e a seed |
| Testes de banco | 51 arquivos `supabase/tests/*.sql` | 0 em todos, 2.038 asserções (eram 49 arquivos e 1.894 na 2.16.0) |
| Build | `npm run build` | Só os três avisos do `qpdf.js` (abaixo) |
| Build da demo | `npm run build:demo` | Só os três avisos do `qpdf.js` |
| Marcadores do `index.html` | `grep -c '<div id="root"></div>' dist/index.html` e `grep -c 'content="noindex,nofollow"' dist/index.html` | 1 e 1 |
| Edge Functions alteradas | `git diff origin/main --stat -- supabase/functions` | Só `_shared/http.ts`, `checkout/index.ts`, `media/index.ts` e `portal/` (`html.ts`, `index.ts` e `share.ts`) |

Os dois builds avisam que `fs`, `path` e `crypto` foram externalizados para o navegador em `@neslinesli93/qpdf-wasm/dist/qpdf.js`. São os ramos Node do Emscripten, presentes desde a 2.12.0; o branch não muda dependências.

Depois de registrar a verificação, uma frase do artigo "Abrir os cursos ao público" mudou (as capas, abaixo). `npm run typecheck`, `npm test`, `npm run build` e `npm run build:demo` rodaram de novo, com o mesmo resultado.

O banco descartável é a cópia `artefatos/qa-2-14` de `supabase/`, com `project_id` `icarus-avaliacoes-qa` e porta 58742, no Supabase CLI 2.109.1. Antes do reset, as migrations, os testes e a seed do branch foram copiados por cima dos da cópia. Cada teste rodou com `docker exec -i <container> psql -X -A -t -v ON_ERROR_STOP=1 -U postgres -d postgres < arquivo` e passa quando sai 0 e a última linha só com número é a contagem de asserções. Os testes de concorrência em Python exigem o ambiente oficial e não rodaram; nenhum deles é desta versão.

### Diferença das Edge Functions

- `portal` é nova (`html.ts`, `index.ts` e `share.ts`), com `verify_jwt = false` no `config.toml`.
- `media` ganha o tipo `preview`, sem sessão, com o limite por IP e por instalação antes da regra da aula.
- `_shared/http.ts` recebe o `limitKey`, que saiu da `checkout` sem mudança no corpo, para a `media` usar o mesmo cálculo do IPv6 por bloco /64.
- `checkout/index.ts` só troca a definição local de `limitKey` pela importação de `_shared/http.ts`. O comportamento não muda, então a `checkout` não precisa ser republicada, e as outras funções que importam `_shared/http.ts` também não.

### Testes de banco por arquivo

Os dois arquivos novos somam 144 asserções. `backend.sql` mudou no branch (lista nominal das seis RPCs de `anon`, no lugar da contagem de duas) e manteve a contagem.

| Arquivo | Saída | Asserções |
| --- | --- | --- |
| `admin_analytics.sql` | 0 | 58 |
| `admin_operations.sql` | 0 | 56 |
| `admin_review.sql` | 0 | 33 |
| `auth_creation.sql` | 0 | 17 |
| `auto_advance.sql` | 0 | 11 |
| `backend.sql` (alterado) | 0 | 117 |
| `bunny_search.sql` | 0 | 5 |
| `catalog_launches.sql` | 0 | 42 |
| `certificate_defaults.sql` | 0 | 38 |
| `certificate_signature.sql` | 0 | 27 |
| `checkout_throttle.sql` | 0 | 16 |
| `content_delete.sql` | 0 | 47 |
| `course_cover_focus.sql` | 0 | 31 |
| `course_showcase.sql` | 0 | 10 |
| `default_sections.sql` | 0 | 22 |
| `feedback.sql` | 0 | 66 |
| `followup.sql` | 0 | 36 |
| `gravatar.sql` | 0 | 20 |
| `installation_brand.sql` | 0 | 33 |
| `installation_logo.sql` | 0 | 69 |
| `installation_modules.sql` | 0 | 111 |
| `integration_credentials.sql` | 0 | 34 |
| `lesson_engagement.sql` | 0 | 120 |
| `lesson_presentation.sql` | 0 | 108 |
| `lesson_youtube.sql` | 0 | 4 |
| `live_events.sql` | 0 | 40 |
| `logout_nonce_cascade.sql` | 0 | 16 |
| `material_lessons.sql` | 0 | 27 |
| `member_search.sql` | 0 | 30 |
| `mfa_outbox.sql` | 0 | 45 |
| `no_video_upload.sql` | 0 | 9 |
| `notifications.sql` | 0 | 59 |
| `optional_mfa.sql` | 0 | 25 |
| `plan_interest_free.sql` | 0 | 9 |
| `plan_listed.sql` | 0 | 39 |
| `podcast_watch_export.sql` | 0 | 15 |
| `podcasts.sql` | 0 | 38 |
| `portal_public.sql` (novo) | 0 | 84 |
| `portal_settings.sql` (novo) | 0 | 60 |
| `post_archive.sql` | 0 | 86 |
| `post_edit_image.sql` | 0 | 42 |
| `ranking.sql` | 0 | 44 |
| `rating_admin.sql` | 0 | 42 |
| `rating_prompts.sql` | 0 | 48 |
| `rating_public.sql` | 0 | 22 |
| `rating_ranking.sql` | 0 | 17 |
| `ratings.sql` | 0 | 50 |
| `remember_session.sql` | 0 | 27 |
| `security_retention.sql` | 0 | 20 |
| `session_rpcs_volatile.sql` | 0 | 1 |
| `upload_limits.sql` | 0 | 12 |

## Stack local, Edge e navegador

Para o navegador, um segundo projeto descartável, a cópia `artefatos/qa-2-17` de `supabase/`, com `project_id` `icarus-portal-qa`, portas 5876x e a rede `supabase_network_icarus-portal-qa` criada à mão (sub-rede `10.251.93.0/24`). O stack subiu com `supabase start -x imgproxy,logflare,vector,supavisor,realtime,studio,postgres-meta`, ou seja, Postgres, Auth, PostgREST, Kong, Storage, Mailpit e o Edge Runtime, servindo as Edge Functions do branch pelo Kong. O banco `icarus-avaliacoes-qa` não foi tocado nesta parte.

- O frontend real foi gerado com `vite build` apontando para o stack (`VITE_SUPABASE_URL=http://127.0.0.1:58761`) numa pasta fora do repositório e servido por `vite preview` em `127.0.0.1:8088`, com `ICARUS_PORTAL_EDGE=http://127.0.0.1:8000`. O `preview` herda o proxy do `vite.config.ts`, então `/`, `/cursos/...`, `sitemap.xml`, `robots.txt` e `/portal-arquivos/...` iam para a Edge, como no Caddy, e o resto ficava com o build.
- A Edge `portal` rodou no host com `deno run --no-lock --node-modules-dir=manual --env-file=service.env --env-file=edge.env --allow-net --allow-env --allow-read=node_modules supabase/functions/portal/index.ts` (porta 8000, `APP_ORIGIN=http://127.0.0.1:8088`, `ICARUS_MODE=local`), lendo o `index.html` do `preview`.
- A Edge `portal` do stack, no contêiner, leu o mesmo `index.html` por `PORTAL_SHELL_URL=http://host.docker.internal:8088/index.html`. O `preview` recusava o host `host.docker.internal` com 403; `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal` resolveu, sem mudar o repositório.
- O navegador foi o Chromium headless do Playwright 1.58.0, isolado, sem o perfil do Chrome do Tibério.

Contas e conteúdo vieram de `artefatos/portal-publico/task-9/qa/setup.mjs`, com um admin, cinco alunos e cinco alunos de apoio pelo Auth admin API; a instalação "Escola Exemplo de Gestão"; os documentos legais publicados (cadastro aberto, então **Criar conta** aparece); dois planos ativos; quatro cursos publicados. "Gestão de academias na prática" tem regra **Planos selecionados** com um plano, capa enviada ao Storage, quatro aulas (duas prévias, uma em vídeo guardado no Storage) e cinco avaliações de alunos de apoio, duas marcadas como depoimento (média 4,6). "Vendas para academias" tem dois planos e uma prévia em vídeo do YouTube. "Comunidade e retenção" é aberto a todos os membros, com cada aluno em 1 de 3 aulas. "Curso interno da equipe" foi escondido pelo admin durante o teste. As 68 capturas, as 17 imagens da troca, os HTML e os relatórios JSON ficam em `artefatos/portal-publico/task-9/`, fora do repositório.

### Portal desligado

Antes de o admin ligar o portal, com a instalação recém-criada:

- `/`, `/cursos/curso-x` e `/cursos/curso-x/modulo/~<id>`, pedidos com `curl -A Googlebot` pelo proxy, voltaram 200 com o corpo idêntico byte a byte ao `index.html` do build, com `noindex,nofollow`.
- `sitemap.xml`, `robots.txt`, `/portal-arquivos/imagem/catalogo/<versão>.png` e `/portal-arquivos/capa/...` voltaram 404.
- Pela stack, `curl http://127.0.0.1:58761/functions/v1/portal/robots.txt` voltou 404 e `/functions/v1/portal/` voltou 200 com o mesmo `index.html` byte a byte. Isso prova o caminho com o prefixo das funções pelo Kong.

### Admin liga o portal (1280 px, claro)

Em Configurações → **Portal público**, o interruptor passou de desligado a ligado com "Portal público ligado.". **Título do topo** "Cursos para gestores de academia" e a frase gravaram com "Topo do catálogo salvo.". Em **Cor da marca**, o código `#ffff00` mostrou "Contraste do texto branco de 1,0:1" e "Escolha uma cor mais escura. O texto branco precisa de contraste de pelo menos 4,5:1." e não gravou; `#12` deu "Use uma cor no formato #RRGGBB."; a amostra **Azul** mostrou "Contraste do texto branco de 6,7:1" e gravou `#1d4ed8` com "Cor da marca salva.". No editor do "Curso interno da equipe", **Esconder do portal público** marcado e **Salvar curso** gravaram `portal_hidden = true`.

### HTML como o Google vê

`curl -A "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"` pelo proxy, com o portal ligado. Os arquivos ficam em `task-9/googlebot/`, com `seo.json` lido por um script que separa as metatags e faz `JSON.parse` de cada bloco JSON-LD.

| Página | Status | Título | `robots` | `canonical` | Open Graph e Twitter | JSON-LD | `h1` no estático |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Catálogo `/` | 200 | "Cursos para gestores de academia · Escola Exemplo de Gestão" | `index,follow` | `/` | `og:image` da imagem do catálogo, 1200 × 630, `summary_large_image` | `ItemList` válido | "Cursos para gestores de academia" |
| Curso | 200 | "Gestão de academias na prática · Escola Exemplo de Gestão" | `index,follow` | `/cursos/gestao-de-academias` | imagem do curso | `Course` válido, com `aggregateRating`, `offers` e `hasCourseInstance` | "Gestão de academias na prática" |
| Prévia em texto | 200 | "Leitura de apoio · Gestão de academias na prática · Escola Exemplo de Gestão" | `index,follow` | endereço da aula com `~` | imagem do curso | `BreadcrumbList` válido | "Leitura de apoio" |
| Prévia em vídeo | 200 | "Boas-vindas ao curso · …" | `index,follow` | endereço da aula | imagem do curso | `BreadcrumbList` válido | "Boas-vindas ao curso" |
| Catálogo com busca `?q=vendas&ordem=title` | 200 | o do catálogo | `noindex,follow` | `/` | imagem do catálogo, sem busca | `ItemList` válido, 1 curso | o do catálogo |
| Aula fechada | 404 | o do `index.html` | `noindex,nofollow` | nenhum | nenhum | nenhum | sem `portal-static` |
| Curso escondido e prévia dele | 404 | o do `index.html` | `noindex,nofollow` | nenhum | nenhum | nenhum | sem `portal-static` |
| Aula com módulo trocado no endereço | 301 para o endereço canônico | | | | | | |

A descrição do curso, que tem `&` no texto, sai escapada (`&amp;`) nas metatags. A ilha `#portal-data` é JSON válido em todas as páginas 200. O `sitemap.xml` (200, `application/xml`) lista o catálogo, os três cursos públicos e as quatro aulas de prévia, sem o curso escondido. O `robots.txt` (200) traz `Allow: /`, `Disallow: /app/`, `Disallow: /admin/` e o endereço do sitemap. Pela stack, com o portal ligado, `/functions/v1/portal/robots.txt` voltou 200 e `/functions/v1/portal/cursos/gestao-de-academias` voltou 200 com `portal-static`.

### Imagem de compartilhamento e capa

- A imagem do catálogo e a do curso voltaram 200, `image/png`, `public, max-age=31536000, immutable`, com 1200 × 630 lidos do cabeçalho do PNG. As duas foram abertas e conferidas, com fundo `#1d4ed8`, o nome da instalação no lugar da logo (não há logo branca), o título em duas linhas, a descrição numa linha terminando em reticências e "4 aulas · 20 min · Nota 4,6 · 5 avaliações" no curso e "3 cursos" no catálogo (o escondido não conta).
- O bucket `icarus-brand` ficou com `share/catalogo-f533afcaaa67f77e.png` e `share/curso-gestao-de-academias-f7afdd4d2c4bba33.png`.
- A versão antiga `0000000000000000` voltou 302 para a atual. A imagem do curso escondido voltou 404.
- A capa `/portal-arquivos/capa/gestao-de-academias/<upload>` voltou 200, `image/png`, imutável.

### Visitante, 1280 e 360 px, tema claro

O resultado foi o mesmo nas duas larguras, sem rolagem horizontal em nenhuma página (`scrollWidth - clientWidth` igual a 0).

1. **Troca do estático pelo React.** Em `/`, com o JS principal atrasado 1,5 s pelo Playwright e depois sem atraso, um laço de `requestAnimationFrame` registrou cada quadro e o screencast do DevTools gravou os quadros pintados (`troca-<largura>-atraso-<ms>/`, com `tempos.json`).

   | Largura | Atraso | Quadros depois do primeiro conteúdo | Quadros sem título | Quadros só com o estático | `h1` no último estático e no primeiro React | CLS |
   | --- | --- | --- | --- | --- | --- | --- |
   | 1280 | 1,5 s | 365 | 0 | 217 | 124 px e 124 px | 0 |
   | 1280 | nenhum | 242 | 0 | 38 | 124 px e 124 px | 0 |
   | 360 | 1,5 s | 424 | 0 | 219 | 108 px e 108 px | 0 |
   | 360 | nenhum | 243 | 0 | 38 | 108 px e 108 px | 0 |

   Nos quatro casos, o React assumiu com os mesmos três cartões, o estático e a ilha saíram do DOM e o título da aba ficou "Cursos para gestores de academia · Escola Exemplo de Gestão". Em três dos quatro casos, o primeiro quadro do screencast sai vazio, de 5 a 9 ms depois do `goto`, antes da primeira pintura do documento (36 a 108 ms); é a navegação, igual em qualquer página. Depois dela, todos os quadros têm o título. Diferenças vistas nos quadros, sem quadro em branco nem salto de layout medido. Com o JS atrasado, a capa do curso volta por um quadro ao fundo escuro antes de reaparecer (ver Observações), e nos quatro casos a busca troca o botão **Buscar** do formulário estático pela lupa do DS.
2. **Busca e ordem.** "vendas" deixou só "Vendas para academias". Com a busca limpa, **Carga horária** ordenou Gestão (20 min), Comunidade (15 min) e Vendas (9 min), e **Ordem alfabética**, Comunidade, Gestão e Vendas. Só `app_portal_catalog` foi pedida.
3. **Curso.** `h1`, "★ 4,6 · 5 avaliações", dois depoimentos com o primeiro nome e a inicial, duas aulas com cadeado, **Assistir à prévia** e o cartão do plano com a parcela e **Comprar este curso**.
4. **Prévia em vídeo do Storage.** **Assistir à prévia** abriu a aula sem abas, comentários, notas nem materiais, com "Continue o curso", **Criar conta** e **Ver o curso**. O `<video>` tocou (`currentTime` 1,02 s, `readyState` 4, 960 px de largura). Ver em Limitações o que a Edge `media` do stack fez nesse passo.
5. **Prévia do YouTube.** Pela Edge `media` do stack, de ponta a ponta e sem interceptação, a resposta foi 200 com `provider: "youtube"` e o `iframe` de `youtube-nocookie.com` carregado na página. O vídeo dentro do `iframe` ficou com `paused: false` e `currentTime` 0 depois de 3 s, então a reprodução do YouTube não ficou provada no Chromium headless.
6. **Aula fechada.** O cadeado de "Montando a equipe" levou a `/entrar?returnTo=/app/cursos/gestao-de-academias/primeiros-passos/~<id>`. Depois de entrar como aluno, a tela voltou a esse mesmo endereço, na aula, com o aviso de acesso restrito e o plano para comprar (o aluno não tem o plano).
7. **Comprar.** **Comprar este curso** levou a `/checkout?plano=plano-gestao`, com o Plano Gestão no resumo. "Vendas para academias" mostrou dois cartões com **Comprar**, rotulados "Comprar Plano Gestão" e "Comprar Plano Completo".
8. **Sem JavaScript.** Com `Emulation.setScriptExecutionDisabled`, o catálogo, o curso e a prévia em texto mostraram o `h1` visível, o `#root` escondido e nenhuma rolagem horizontal.

Sem erro de página nem de console nesta parte.

### Membro e admin, 360 e 1280 px, claro e escuro

Um aluno por combinação, com o tema gravado no perfil, e o admin com o tema da combinação. O resultado foi o mesmo nas quatro.

1. `/cursos/comunidade-e-retencao` levou o aluno conectado a `/app/cursos/comunidade-e-retencao`, a página completa da área. O convite "Como está sendo o curso?" abriu com o aviso de depoimento público e foi pulado.
2. **Avaliar curso** abriu o diálogo com "Seu comentário pode aparecer como depoimento na página do curso, aberta ao público, com seu primeiro nome e a inicial do sobrenome.".
3. O endereço público de uma aula (`/cursos/comunidade-e-retencao/rotinas/~<id>`) levou à mesma aula em `/app/cursos/...`. Essa aula não é prévia, então o documento veio da Edge com 404 e `noindex` antes de o React redirecionar; é o único erro de console das quatro combinações e é o esperado.
4. Como admin, a aba **Portal público**, a seção **Cor da marca** e o editor do curso com **Esconder do portal público** marcado, sem rolagem horizontal.

### Limite da mídia de prévia

Pela Edge `media` do stack, na prévia do YouTube, com `cf-connecting-ip`:

- Dos 31 pedidos de `198.51.100.23` no mesmo minuto, 30 voltaram 200 e o 31º voltou 429 `RATE_LIMITED` ("Muitas tentativas. Aguarde um minuto e tente novamente."). Outro IPv4 continuou com 200.
- 30 endereços diferentes de `2001:db8:abcd:12::/64` (um pedido cada) receberam 200; o 31º, de `2001:db8:abcd:12:ffff::9`, no mesmo /64, recebeu 429. `2001:db8:abcd:13::1`, de outro /64, recebeu 200.
- `public.rate_limits` ficou com duas linhas `portal_media_ip` de 30 e uma `portal_media` com os 62 pedidos aceitos; as recusas por IP não contam no teto da instalação. O banco guarda só a chave derivada.

### Admin desliga o portal

O interruptor voltou a desligado com "Portal público desligado.". O visitante em `/` e em `/cursos/gestao-de-academias` foi para `/entrar?returnTo=...`, como antes da versão, e pelo proxy as duas páginas voltaram idênticas ao `index.html`; `sitemap.xml`, `robots.txt`, a imagem do curso e a capa voltaram 404, a `media` de prévia voltou 404 "Portal indisponível." e `app_portal_catalog` pela API voltou 400 `P0001` "Portal indisponível.".

Ao terminar, o `vite preview`, a Edge em deno e o stack `icarus-portal-qa` foram parados (`supabase stop --no-backup`) e a rede removida. O banco `icarus-avaliacoes-qa` continua no ar para a rodada de correção.

## Pendente

- **Validador de Open Graph** (Facebook Sharing Debugger ou equivalente) e **Teste de pesquisa aprimorada do Google** precisam de uma instalação de ensaio publicada com o bloco do Caddy e uma URL pública. Não rodaram e não estão aprovados.
- Bloco do Caddy com `caddy validate` e as conferências de `curl` de "Portal público no servidor web", na mesma instalação de ensaio.
- Edge `portal` e `media` no Supabase hospedado (Content-Type do HTML, `cf-connecting-ip` preenchido pela Cloudflare).

## Observações para a revisão

Nada foi corrigido em código nesta tarefa.

- **Capa pisca na troca.** Com o JS principal atrasado 1,5 s, na troca do estático pelo React a capa do curso com imagem volta por um quadro ao fundo escuro da capa e reaparece no quadro seguinte (18 a 33 ms), nas duas larguras. Sem atraso, o React já assumiu com a capa à vista. O `<img>` do React (`src/pages/portal.tsx:48`) é um elemento novo, que decodifica de novo a imagem que o estático (`supabase/functions/portal/html.ts:57`) já mostrava. Reproduz com `PHASE=visitor node qa.mjs` e os quadros `003` e `004` de `troca-360-atraso-1500/`. Não é quadro em branco nem deslocamento de layout (CLS 0).
- **Busca diferente no estático.** O formulário estático tem o botão **Buscar** em texto (`html.ts:98-99`) e o React usa a busca do DS com a lupa, sem o botão. A 360 px, a linha da ordem perde o botão na troca, e a grade sobe cerca de 2 px (menor já registrado na Task 7).
- **Portal desligado em `/`.** O visitante pede `app_portal_catalog` (ou `app_portal_course` em `/cursos/...`), recebe 400 "Portal indisponível." e só então vai para a tela de entrar. O console mostra esses 400, que não existiam na 2.16.0 (relacionado ao menor da Task 7 sobre o quadro intermediário).
- **Ajuda sem a ordem.** O artigo "Abrir os cursos ao público" cita a busca, mas não a ordem do catálogo (menor adiado da Task 7).

## Ajuda

Os rótulos do artigo "Abrir os cursos ao público" conferem com as telas finais das Tasks 4 a 8 (**Portal público**, **Título do topo**, **Frase do topo**, **Salvar topo do catálogo**, **Endereço do portal**, **Mapa do site**, **Esconder do portal público**, **Salvar curso**, a marcação da aula de prévia, **Salvar conteúdo**, **Assistir à prévia**, **Ver o curso**, **Logo branca** e **Cor da marca**). Uma frase deixou de bater com o comportamento final. Sem o bloco do servidor web, as capas também não chegam ao visitante, porque o React pede `/portal-arquivos/capa/...` e o fallback do site devolve o `index.html`, então a capa dá lugar ao nome do curso. A frase passou a dizer isso, e o parágrafo de atualização do guia de operação diz o mesmo.

## Limitações

- **Arquivo do Storage pela `media`.** A Edge `media` do stack fez a regra da prévia, o limite e a assinatura da URL, e respondeu 503 "Endereço público do arquivo não configurado.", porque `publicStorageUrl` (`supabase/functions/_shared/storage.ts`) só aceita origem pública `http` na porta oficial 58521 do modo local, e a 58521 é do stack `icarus-courses-local`, que não foi tocado. Nesse passo, o Playwright registrou a resposta real da Edge e entregou ao player a URL assinada pelo Storage do mesmo stack, na origem pública dele. A entrega da URL pela Edge fica coberta pelos testes de `tests/integration/edge_test.ts` e pela prévia do YouTube, que passou pela Edge de ponta a ponta.
- O vídeo da prévia no Storage é o `demo/aula.mp4` recodificado em VP9 dentro de MP4, porque o Chromium do Playwright não decodifica H.264. O bucket `icarus-private` aceita `video/mp4`, e o arquivo foi gravado direto no Storage com a credencial de serviço, como os envios anteriores à 2.13.0.
- A reprodução do YouTube e do Bunny não foi provada no navegador headless.
- A logo branca na imagem de compartilhamento não foi exercida aqui; a instalação de QA não tem logo, então a imagem usou o nome. Os casos de logo SVG, PNG, WebP e acima do teto estão em `tests/integration/portal_share_test.ts`.
- A troca foi medida no catálogo. Na página do curso e na aula, o estático e o React foram comparados nas capturas da Task 8.

## Inventário para a readaptação com prefixo `ica_`

- **Colunas novas.** `app_private.installation_brand.brand_color` (`text`, padrão `#000000`, formato `#rrggbb`), `portal_enabled` (`boolean`, padrão `false`), `portal_title` (`text`, padrão `Cursos`, 1 a 80 caracteres) e `portal_subtitle` (`text`, padrão vazio, até 200 caracteres); `public.courses.portal_hidden` (`boolean`, padrão `false`).
- **Funções novas em `public`.**
  - `app_admin_save_brand_color(text)` e `app_admin_save_portal(boolean, text, text)`, só `authenticated`, com a conferência de admin dentro.
  - `app_portal_catalog(text, integer, text)`, `app_portal_course(text)`, `app_portal_lesson(uuid)` e `app_portal_sitemap()`, para `anon` e `authenticated`, com comentário `anon-ok`.
  - `app_portal_cover(text, uuid)`, `app_portal_media(uuid)` e `app_portal_media_throttle(text)`, só `service_role`.
- **Funções novas em `app_private`**, sem `grant` a ninguém: `white_contrast(text)`, `portal_open()`, `plain_text(text, integer)`, `course_testimonials(uuid, uuid)`, `portal_course(uuid)`, `portal_preview(uuid)` e `portal_card(uuid)`.
- **Funções recriadas com a mesma assinatura e os mesmos grants.**
  - Na `202611290007`: `app_public_context(text)`, `app_bootstrap()`, `app_admin_save(text, uuid, jsonb)` e `app_admin_audit(text, integer)`.
  - Na `202611290008`: `app_course_testimonials(uuid)`, `app_private.course_rating(uuid, uuid)` e `app_private.unlock_plans(uuid, boolean, text, uuid[])`.
- **Edge Functions.** `portal`, nova, com `verify_jwt = false`; `media`, alterada (tipo `preview`). `checkout` e `_shared/http.ts` mudam só pela troca de lugar do `limitKey`.
- **Configuração da Edge.** `PORTAL_SHELL_URL`, opcional, com o endereço do `index.html` publicado que a `portal` lê; sem ele, vale `APP_ORIGIN/index.html`.
- **Servidor web.** O bloco do Caddy chama a Edge pelo caminho `/functions/v1/portal{uri}` na origem do Supabase. Se a função for publicada com outro nome, o `rewrite` dos dois `reverse_proxy` muda junto.
- **Fontes.** A imagem de compartilhamento usa `/brand/Inter-Regular.ttf` e `/brand/Inter-SemiBold.ttf`, que a Edge busca na mesma origem do `index.html`, então os dois arquivos precisam estar publicados com o frontend.
- **Storage.** Prefixo `share/` no bucket público `icarus-brand`, com `share/catalogo-<versão>.png` e `share/curso-<curso>-<versão>.png`.
- **Limites.** Buckets `portal_media_ip` (30 por minuto, chave derivada do IP) e `portal_media` (600 por minuto na instalação) em `rate_limits`.

## Correções da revisão final

Rodada de 29/nov/2026 sobre `9e8ba2c`, com os ajustes pedidos na revisão final do branch e na revisão da Task 9. Nenhuma migration nem teste SQL mudou, então o `db reset` e os 51 arquivos de `supabase/tests` não rodaram de novo e os números acima continuam valendo. Todos os comandos saíram com código 0.

| Passo | Resultado |
| --- | --- |
| `npm run typecheck` | Sem erros |
| `npm test` | 83 arquivos e 787 testes passaram (eram 778) |
| `node scripts/test-integrations.mjs` | 133 testes passaram e nenhum falhou (Deno 2.9.8); o teste da aula de prévia ganhou o caso de áudio |
| `node --test scripts/clean-install.test.mjs scripts/local.test.mjs` | 23 testes passaram |
| `npm run build` e `npm run build:demo` | Só os três avisos do `qpdf.js`; o `dist/index.html` mantém `<div id="root"></div>` e `noindex,nofollow` |

O que mudou e foi conferido:

- **Portal desligado.** A página do visitante lê `portal_enabled` de `app_public_context`, o mesmo pedido da moldura, que a ilha da Edge já semeia com o portal ligado. Desligado, ou sem o campo, ela vai direto para o mesmo endereço em `/app`, sem a moldura com **Entrar** e **Criar conta** e sem pedir as RPCs do visitante. Enquanto o contexto não chega, aparece só o carregando; se ele falhar, o erro com **Tentar novamente**, também sem a moldura. Isso resolve as observações "Portal desligado em `/`" e o 400 no console.
- **Id de aula malformado.** `/cursos/<curso>/<módulo>/~abc`, ou um id com maiúsculas ou sobra, mostra **Página não encontrada** com o portal ligado, sem pedir `app_portal_lesson`, pela mesma expressão da Edge. O `~` codificado (`%7E`) continua abrindo a aula. Com o portal desligado ou com sessão, vai para a área como as outras rotas públicas.
- **Prévia em áudio.** O HTML estático da aula de áudio sai com `portal-player is-audio` e o texto "Preparando a prévia…", o mesmo primeiro quadro do React, no lugar da caixa 16:9.
- **Caddy.** O bloco de "Portal público no servidor web" ganhou um `handle_errors` que entrega o `index.html` em `/` e `/cursos/...` quando o Caddy não alcança a Edge. `caddy validate` passou no bloco do guia, como está escrito, no Caddy 2.8.4 e no 2.6.2. Contra um upstream falso, nas duas versões, conexão recusada, nome inexistente e falha de TLS deram 502 com o `index.html` estático em `/`, `/?q=...` e `/cursos/...` (antes, 502 sem corpo), e `sitemap.xml`, `robots.txt` e `/portal-arquivos/...` ficaram com 502 sem corpo. Com o upstream no ar, o comportamento ficou o mesmo, com a página da Edge com uma só CSP e `text/html; charset=utf-8`, o 503 virando o `index.html` com 200, o 404 passando, o XML intacto, `/index.html` com 200 e o HEAD funcionando. A configuração e a saída estão em `artefatos/portal-publico/fix-final/caddy/`.
- **Textos.** CHANGELOG e o artigo "Abrir os cursos ao público" falam do conteúdo da aula que não é prévia, porque os títulos das aulas fechadas aparecem com cadeado. CHANGELOG, guia de operação e descrição do PR dizem a mesma ordem (migrations, Edges, frontend e, só quando um admin for ligar o portal, o bloco do Caddy com a Edge `portal` já publicada). O guia diz que o teto de 600 por minuto é um só para todos os visitantes. A razão da ordem passou a ser o painel, porque o frontend novo não depende mais das RPCs do visitante com o portal desligado. O inventário para a readaptação `ica_` ganhou `PORTAL_SHELL_URL`, o caminho `/functions/v1/portal` do Caddy e as fontes `/brand/Inter-*.ttf`.

No navegador, com o Chromium headless do Playwright, o build do branch em `vite preview` com o proxy das rotas públicas, a Edge `portal` em deno e um Supabase falso (`artefatos/portal-publico/fix-final/qa/mock.mjs`), a 1280 e a 360 px:

- Com o portal desligado, em `/`, `/cursos/estrategia`, numa aula de prévia e numa aula com id malformado, o visitante chegou a `/entrar?returnTo=/app/...` sem a moldura do portal aparecer em nenhum momento (um `MutationObserver` procurou `.portal-top` desde o início do documento), sem pedido `app_portal_*` e sem erro de console. Só a aula malformada mostra o 404 do próprio documento, que a Edge devolve para o endereço fora do formato.
- Com o portal ligado, a aula `~abc` mostrou **Página não encontrada** com **Ver todos os cursos** para `/`, sem **Tentar de novo**, com `app_public_context` como único pedido e sem rolagem horizontal.
- Na prévia em áudio com o JS principal atrasado 1,5 s, o último quadro do estático e o primeiro do React têm o player com 74 px de altura, na mesma posição, e a descrição no mesmo lugar (312 px a 1280 e 286 px a 360). Antes da correção do texto, só com `is-audio`, o estático tinha 48 px e a descrição descia 25 px na troca. Depois da troca, o player cresce 28 px quando o controle de áudio chega, como no player do membro (CLS 0,007 a 1280 e 0,022 a 360).

As capturas e o `report.json` ficam em `artefatos/portal-publico/fix-final/`.
