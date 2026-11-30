# Verificação da 2.18.0

Registro dos Steps 3 a 5 da Task 6 do plano [2026-11-30-tela-de-acesso.md](2026-11-30-tela-de-acesso.md), que também cobre a entrega da [Prateleira](2026-11-30-prateleira.md). Feito em 30/nov/2026 sobre o branch `feat/tela-de-acesso` depois da revisão final e da onda de correção (`53a7cc7`), já com a versão 2.18.0, o CHANGELOG e o guia de operação. Antes das suítes entraram as três correções da ruling dos resíduos da onda final, no commit `4fa19d3`, e tudo abaixo roda sobre ele.

## Correções antes da verificação

Commit `4fa19d3`, "fix: faixa do diálogo, largura do formulário no tablet e tabela de migrations".

- **Faixa do diálogo de tela cheia.** De 768 a 960 px, o bloco de Tela cheia e Flutuante em `src/access-layout.css` zerava o `padding-inline-end: 72px` que `src/pages/admin-access.css` dá à faixa abaixo de 768 px, e o **Fechar** cobria o fim do título. Uma regra em `admin-access.css`, com a especificidade daquele bloco, mantém os 72 px abaixo de 960 px dentro de `.admin-access-fullscreen` nos dois layouts.
- **Largura do formulário na coluna.** A partir de 600 px, no modo coluna (abaixo de 768 px em todos os layouts e abaixo de 960 px na Tela cheia e no Flutuante), o formulário fica com 480 px, a largura do cartão do Clássico em `style.css`, e centralizado. Abaixo de 600 px continua com a largura inteira.
- **Tabela de migrations.** `docs/operations.md` ganhou as linhas de `202611290006`, `202611290007` e `202611290008` na tabela "Migrations e fluxos da árvore atual", no estilo das outras.

Conferência na demonstração (`vite --mode demo`), com um título longo, nos cinco layouts a 360, 700, 800 e 959 px no claro, na tela real e no **Visualizar em tela cheia** do painel. O mesmo script rodou antes e depois da correção (`artefatos/qa-2-18/parte-a/antes` e `depois`).

| Medida | Antes | Depois |
| --- | --- | --- |
| Formulário a 700 px (Moderno, Tela dividida, Tela cheia, Flutuante) | 700 px | 480 px, 110 px de cada lado |
| Formulário a 800 e 959 px (Tela cheia, Flutuante) | 800 e 959 px | 480 px, centralizado |
| Fim do título da faixa no diálogo, contra o começo do **Fechar**, a 800 px | 784 px contra 740 px, sobreposto | 728 px contra 740 px |
| O mesmo a 959 px | 943 px contra 899 px, sobreposto | 887 px contra 899 px |
| 360 px, todos os layouts | Largura inteira | Igual |
| Tela real contra o diálogo do painel | Iguais | Iguais nas 20 combinações |

`npx vitest run src/access-layout.test.tsx src/admin-access.test.tsx` passou com 43 testes, e `npm run typecheck` saiu sem erros. As mudanças são só de CSS; o jsdom não mede layout, então a prova é a das capturas.

## Comandos e resultados

Rodados em sequência sobre `4fa19d3`. Todos saíram com código 0.

| Passo | Comando | Resultado |
| --- | --- | --- |
| Tipos | `npm run typecheck` | Sem erros |
| Telas | `npm test` | 90 arquivos e 893 testes passaram (eram 83 e 787 na 2.17.0) |
| Edge Functions | `node scripts/test-integrations.mjs` | 158 testes passaram e nenhum falhou (Deno 2.9.8; eram 133) |
| Instalador | `node --test scripts/clean-install.test.mjs scripts/local.test.mjs` | 23 testes passaram |
| Instalação limpa do banco | `SUPABASE_PROFILE=supabase supabase --workdir <cópia> db reset` | 77 migrations aplicadas em ordem, de `202611230001` a `202611300002`, e a seed |
| Testes de banco | 53 arquivos `supabase/tests/*.sql` | 0 em todos, 2.276 asserções (eram 51 arquivos e 2.038 na 2.17.0) |
| Ensaio de atualização | `202611300001` e depois `202611300002` com psql sobre um banco em `202611290008` | Abaixo |
| Build | `npm run build` | Só os três avisos do `qpdf.js` |
| Build da demo | `npm run build:demo` | Só os três avisos do `qpdf.js` |
| Marcadores do `index.html` | `grep -c '<div id="root"></div>' dist/index.html` e `grep -c 'content="noindex,nofollow"' dist/index.html` | 1 e 1 |
| Edge Functions alteradas | `git diff origin/main --stat -- supabase/functions` | Os nove arquivos esperados (abaixo) |

Os dois builds avisam que `fs`, `path` e `crypto` foram externalizados para o navegador em `@neslinesli93/qpdf-wasm/dist/qpdf.js`. São os ramos Node do Emscripten, presentes desde a 2.12.0; o branch não muda dependências. A comparação com `origin/main` usou a referência local, em `7733b4b`, a base do branch, sem `fetch`.

O banco descartável é a cópia `artefatos/qa-2-18/supabase` de `supabase/`, com `project_id` `icarus-acesso-qa`, portas 5878x e a rede `supabase_network_icarus-acesso-qa` criada à mão (sub-rede `10.251.118.0/24`), no Supabase CLI 2.109.1. As migrations e os testes da cópia foram conferidos idênticos aos do branch com `diff -rq` antes do reset. Cada teste rodou com `docker exec -i supabase_db_icarus-acesso-qa psql -X -A -t -v ON_ERROR_STOP=1 -U postgres -d postgres < arquivo` e passa quando sai 0; a contagem é a última linha só com número. Os testes de concorrência em Python exigem o ambiente oficial e não rodaram; nenhum deles é desta versão. Os stacks `icarus-courses-local` e `icarus-avaliacoes-qa` não foram tocados.

### Diferença das Edge Functions

`git diff origin/main --stat -- supabase/functions` lista nove arquivos, 249 linhas acrescentadas e 21 removidas.

- `upload/access.ts` (novo), `upload/brand.ts` e `upload/index.ts`: a gravação da tela de acesso numa requisição (`kind=access-screen`), com a logo e o fundo.
- `shelf/index.ts` e `shelf/github.ts` (nova função `shelf`, `verify_jwt = false`): as estrelas e a data do GitHub.
- `portal/index.ts`, `portal/html.ts` e `portal/share.ts`: `/prateleira`, a imagem de compartilhamento dela e o endereço no `sitemap.xml`.
- `_shared/client.ts`: `throttle` passou a devolver o resultado da RPC, que a `shelf` usa. O comportamento de `checkout`, `reauthenticate` e `media` não muda.

Nenhum outro arquivo de `supabase/functions` mudou.

### Testes de banco por arquivo

Os dois arquivos novos somam 238 asserções. `backend.sql` passou a listar as sete RPCs de `anon`, `installation_logo.sql` espera os quatro tipos do bucket `icarus-brand`, `installation_modules.sql` inclui a Prateleira desligada e `portal_public.sql` espera `courses` e `shelf` no sitemap; os quatro mantiveram a contagem.

| Arquivo | Saída | Asserções |
| --- | --- | --- |
| `access_screen.sql` (novo) | 0 | 80 |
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
| `installation_logo.sql` (alterado) | 0 | 69 |
| `installation_modules.sql` (alterado) | 0 | 111 |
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
| `portal_public.sql` (alterado) | 0 | 84 |
| `portal_settings.sql` | 0 | 60 |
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
| `shelf.sql` (novo) | 0 | 158 |
| `upload_limits.sql` | 0 | 12 |

### Ensaio de atualização

Os dois ensaios das Tasks 1, juntos, no mesmo banco descartável. As duas migrations novas saíram da pasta da cópia, um `db reset` aplicou as 75 até `202611290008` (o histórico da 2.17.0) e o resto foi como superusuário. O log está em `artefatos/qa-2-18/ensaio/ensaio.log` e o script em `scripts/qa-2-18/ensaio.sh`.

1. Histórico com 75 versões, a última `202611290008`, e nenhum perfil.
2. Uma pessoa fictícia criada direto em `auth.users`, o que criou um perfil (instalação existente).
3. **Comunidade** desligada: `modules_json()` deu `{"help": true, "ranking": true, "support": true, "feedback": true, "podcasts": true, "community": false, "materials": true, "live_events": true}`, e o bucket `icarus-brand` aceitava `{image/png,image/webp,image/svg+xml}`.
4. `202611300001` com psql saiu 0. A instalação ficou no **Clássico** (`classic|f|||white|default|||`), o bucket passou a `{image/png,image/webp,image/svg+xml,image/jpeg}`, `app_public_context()->'access_screen'` devolveu as nove chaves com `"layout": "classic"`, e os módulos não mudaram.
5. `202611300002` com psql saiu 0. Os módulos ficaram iguais, com `"shelf": false` a mais e a **Comunidade** ainda desligada. A Prateleira se chama "Prateleira", a frase está vazia, `app_public_context()->'shelf_name'` é nulo com o módulo desligado, as duas tabelas estão vazias e o layout continua **Clássico**.

Depois do ensaio, as migrations voltaram à cópia e um novo `db reset` aplicou as 77. Sem perfis, a instalação limpa nasce na **Tela dividida** (`split`).

No stack completo, numa transação desfeita no fim, a reserva do claim da Edge `shelf` com um item vencido havia 25 h: `github_due` verdadeiro antes, `app_shelf_github_claim()` devolveu o repositório, `github_checked_at` ficou em `now() - 23.00 h`, `github_due` passou a falso e um segundo claim veio vazio (`artefatos/qa-2-18/ensaio/claim-23h.log`).

## Stack local, Edge e navegador

O mesmo projeto descartável subiu com `supabase start -x imgproxy,logflare,vector,supavisor,realtime,studio,postgres-meta`: Postgres, Auth, PostgREST, Kong, Storage, Mailpit e o Edge Runtime com as Edge Functions do branch. Na cópia, e só nela, `site_url` passou a `http://127.0.0.1:8097` e os limites locais do Auth subiram (`email_sent` 100, `sign_in_sign_ups` 300 e `token_verifications` 300), para a matriz de telas não esbarrar nos limites por IP. O `functions/.env` da cópia tinha `APP_ORIGIN`, `ICARUS_MODE=local` e `PORTAL_SHELL_URL`, sem `GITHUB_TOKEN`.

- O frontend foi gerado com `vite build` contra o stack (`VITE_SUPABASE_URL=http://127.0.0.1:58781` e `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA`, a chave de teste da Cloudflare) numa pasta fora do repositório e servido por `vite preview` em `127.0.0.1:8097`.
- Desta vez, `ICARUS_PORTAL_EDGE` apontou direto para a Edge `portal` do stack, pelo Kong (`http://127.0.0.1:58781/functions/v1/portal`), sem a cópia em deno no host da 2.17.0. Assim `/`, `/prateleira`, `sitemap.xml`, `robots.txt` e `/portal-arquivos/...` vinham do Edge Runtime real. Com o portal desligado, `/` e `/functions/v1/portal/` voltaram idênticos byte a byte ao `index.html` do build.
- A `portal` do contêiner leu o `index.html` por `PORTAL_SHELL_URL=http://host.docker.internal:8097/index.html`, com `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal` no `preview`.
- O navegador foi o Chromium headless do Playwright 1.58.0, isolado, sem o perfil do Chrome do Tibério, com `waitUntil: 'load'` e espera explícita (o `networkidle` não termina com o Turnstile).
- O Edge Runtime não teve limite de CPU nem de worker nesta rodada; a máquina tinha 53 contêineres de outros projetos.

Contas e conteúdo vieram de `scripts/qa-2-18/setup.mjs`: um admin, um aluno, uma conta para a recuperação, uma com autenticador TOTP e uma sem o onboarding concluído, pelo Auth admin API; a instalação "Escola Exemplo de Gestão" com a cor `#1d4ed8`; os documentos legais publicados (cadastro aberto); um curso; e a Prateleira ligada com três categorias e sete itens, um em rascunho e dois repositórios públicos do GitHub. O código TOTP saiu de `scripts/qa-2-18/totp.mjs`, o RFC 6238 com o `crypto` do Node, porque o `oathtool` não está instalado nesta máquina; o script confere o vetor de teste do RFC antes de usar. Capturas, relatórios JSON e logs ficam em `artefatos/qa-2-18/`, e os scripts em `scripts/qa-2-18/`, fora do repositório.

### Telas de acesso

Matriz em `artefatos/qa-2-18/acesso/`, com 182 capturas, em `scripts/qa-2-18/acesso.mjs`. O tema escuro foi forçado com `data-theme="dark"` na raiz, porque o visitante usa o claro.

| Grupo | Telas | Layouts | Larguras e temas | Capturas |
| --- | --- | --- | --- | --- |
| Padrão | As oito | Tela dividida | 360 e 1280, claro e escuro | 32 |
| Layouts e inverter | Entrar e criar conta | Os cinco, com e sem inverter | 360 e 1280, claro e escuro | 72 a mais (80 com as do grupo anterior) |
| Outros layouts | Esqueci a senha, nova senha, confirmar email, `/auth/callback`, primeira senha do convite e código de segurança | Clássico, Moderno, Tela cheia e Flutuante | 360 e 1280, claro | 48 |
| Invertidas | As mesmas seis | Os cinco, invertidos | 1280, claro | 30 |

- **Como cada tela foi aberta.** Entrar, criar conta (documentos legais publicados), esqueci a senha, confirmar email e `/auth/callback` com `error_description` (a tela "Link expirado ou inválido") sem conta. Nova senha pelo link de recuperação do Mailpit, pedido na própria tela de esqueci a senha. Primeira senha pelo link de convite do Mailpit. O painel não tem ação de convidar: o convite do produto sai do pagamento (`finishPaidOrder` em `supabase/functions/_shared/payment.ts`), e o script fez as mesmas duas chamadas do Auth admin API (criar o usuário com `icarus_password_setup_required` e `invite` com retorno a `/auth/callback`). Código de segurança depois da senha certa da conta com TOTP.
- **Resultado.** Nenhum problema nas 182: o layout pedido em todas, sem rolagem horizontal, a logo e os links **Termos de uso** e **Privacidade** dentro do formulário nos quatro layouts com lado visual e no topo e no rodapé no **Clássico**, e a faixa do celular com no máximo duas linhas. Nenhum erro de página nem de console do app.
- **Turnstile.** O token do widget de teste chegou nas 114 capturas de entrar, criar conta, esqueci a senha e confirmar email, e a caixa ficou dentro do formulário em todas. A 360 px, a caixa tem 328 px nos layouts novos (16 px de cada lado) e 278 px no **Clássico** (21 px de cada lado). Na captura de página inteira de criar conta a 360 px, o widget fica abaixo da primeira dobra e saiu em branco, porque o iframe não é pintado quando a janela só cresce na hora da captura; as 20 combinações foram recapturadas com a janela já alta (`acesso/cadastro-360/`), com o token e o widget à vista em todas.
- **Fluxos concluídos** (`acesso/fluxos/`). A senha nova salva levou a `/app/cursos` e valeu num login do zero. A primeira senha do convite levou ao onboarding ("Complete seu perfil") e zerou `password_setup_required`. O código TOTP certo entrou em `/app/cursos` com a sessão em `aal2`, depois de `challenge` e `verify` 200.
- **Onboarding igual ao de antes.** Com a Tela dividida e com a Tela cheia, a 360 e 1280 px, a conta sem a etapa concluída foi para `/onboarding` com a moldura pública de antes (`header.public-top`), sem `.access-screen`, sem os links do portal e sem rolagem horizontal.

### Aba Tela de acesso do painel

Quatro rodadas, a 1280 e 360 px, no claro e no escuro, em `scripts/qa-2-18/painel-acesso.mjs`, com as capturas em `artefatos/qa-2-18/painel-acesso/`. Em cada uma, pelo Chromium e pela Edge `upload` do stack:

1. **Cancelar.** Trocar para **Moderno** e mudar o título, depois **Cancelar**, voltou ao salvo e deixou **Cancelar** desligado.
2. **Envio.** A paisagem de 1920 × 1080 em PNG (173.149 bytes) virou WebP no navegador e entrou como **Imagem**. A logo SVG de 328 bytes, só com formas, voltou da prévia da Edge limpa e com a proporção 4,32. **Visualizar em tela cheia** mostrou a tela com as duas, sem salvar.
3. **Salvar.** "Tela de acesso salva." gravou `image`, `access/background-<id>.webp` e `access/logo-<id>.svg`, com só esses dois arquivos em `access/` no bucket. A logo da rodada anterior saiu do bucket ao ser trocada. A tela real, num contexto sem conta, mostrou o fundo e a logo pelas URLs públicas do Storage.
4. **Fundo pronto.** Trocar para **Gradiente** e salvar tirou a imagem do bucket e manteve a logo; a tela real passou ao gradiente.
5. **Rolagem horizontal** zero na aba, no começo e no fim.

Na primeira execução, a rodada de 360 px no escuro recebeu 422 ao salvar. A causa é o limite `brand-asset` de 10 arquivos por minuto por admin: as rodadas seguidas gravaram 10 na mesma janela, e o próximo `app_brand_asset_begin` recusou. Com o contador em 10 posto à mão, o **Salvar** recusa de novo, sem mudar o banco, com a frase "Operação não autorizada ou indisponível. Confira os dados e tente novamente." (ver Observações). A rodada repetida depois da janela passou inteira.

**Fundo em JPEG, pelo caminho do Safari.** Um script de início fez o `toBlob("image/webp")` devolver PNG, como faz o Safari, e o otimizador gerou JPEG. **Salvar** gravou `access/background-<id>.jpg` com `image/jpeg` (53.067 bytes) no bucket, e a tela real carregou o fundo com 200 e `image/jpeg` (`painel-acesso/jpeg-safari.json`).

**Com o portal ligado**, a logo da tela de entrar levou ao catálogo, na **Tela dividida** e no **Clássico**: `href="/"`, chegada em `/` com o `h1` "Cursos".

### Conferências pedidas pela revisão final

- **Tela cheia e Flutuante a 800 px.** Na tela real, o formulário tem 480 px, com 160 px de cada lado. No diálogo do painel, o título termina em 728 px e o **Fechar** começa em 740 px.
- **`/cadastro` a 1280 × 720 com título e descrição no limite** (100 e 300 caracteres) em Moderno, Tela dividida, Tela cheia e Flutuante. O título fica dentro da dobra, de 293 a 601 px (322 a 630 px no Flutuante). A descrição continua abaixo da dobra, até 841 px (870 px no Flutuante), porque o lado visual cresce com o formulário de cadastro e o texto fica no meio dessa altura; nada é cortado e a página rola. Pelo critério da revisão, só se corrigiria com o título fora da dobra.
- **Baixar logo com `?download` no Chromium.** O link leva a `.../access/logo-<id>.svg?download=`, e o Storage responde com `content-disposition: attachment`. O Chromium baixou `logo-<id>.svg`, com 466 bytes, o mesmo tamanho do objeto no bucket, e o admin continuou em `/admin/configuracoes?aba=acesso` (`painel-acesso/baixar.json`).
- **Aba marcada no claro.** **Textos**, marcada, é a pílula branca sem borda e com sombra; no escuro, os tokens das abas de Configurações.
- **Reordenar na Prateleira.** Desmarcado, o botão está ligado, com texto `rgb(9, 9, 11)` sobre branco e opacidade 1 no claro, e `rgb(229, 226, 225)` sobre `rgb(31, 31, 31)` no escuro; marcado, fica escuro com `aria-pressed="true"`.
- **Topo do portal a 360 e 768 px, com e sem a Prateleira, e o anel de foco da marca.** Pelo teclado (o foco da rota começa no título, então Shift+Tab sobe até a marca), o anel de 2 px com 3 px de afastamento envolve só o nome da instalação: 142 px a 360 e 228 px a 768, com e sem as seções (`prateleira/foco-marca/`). Com a Prateleira, o topo traz **Cursos** e **Prateleira**; sem ela, só a marca, **Entrar** e **Criar conta**. Sem rolagem horizontal em nenhum caso.
- **Reserva de 23 h no claim.** Acima, no ensaio.

### Prateleira

Em `scripts/qa-2-18/prateleira.mjs`, com as capturas em `artefatos/qa-2-18/prateleira/`.

1. **Edge `shelf` com repositórios públicos reais.** Antes da visita, `supabase/supabase` e `excalidraw/excalidraw` estavam sem números. Ao abrir `/app/prateleira`, a página chamou a Edge, que consultou a API do GitHub de dentro do contêiner e respondeu 200 `{"updated":2}`. O banco ficou com 115.640 estrelas e a última atualização em 30/nov para o Supabase e 136.575 estrelas para o Excalidraw. A página leu de novo e mostrou "Grátis · 115,6 mil estrelas · Última atualização em 30 de nov. de 2026", que continuou depois de recarregar. A prévia do GitHub (`opengraph.githubassets.com`) carregou com 1200 px.
2. **Membro, a 1280 e 360 px, no claro e no escuro.** "Mostrando 6 de 6". A busca "imagens" deixou só Midjourney ("Mostrando 1 de 6", `?q=imagens`). **Design**, **App** e **Fácil** deixaram Excalidraw e Figma (`?categoria=Design&tipo=app&nivel=easy`). **Sem custo** pelo clique do mouse marcou a caixa, deu "Mostrando 3 de 6", manteve o foco na caixa e a rolagem em 120 px. **Copiar link** do n8n pôs `https://n8n.io` na área de transferência real, com "Link copiado." e o foco no botão. **Copiar pedido de verificação para a sua IA** copiou o texto que começa com "Quero instalar ou usar n8n (https://n8n.io). Antes, verifique para mim:" e mostrou "Pedido copiado. Cole na sua IA.". **Abrir** abriu `https://n8n.io/` em aba nova. Sem rolagem horizontal.
3. **Visitante, com o portal ligado, a 1280 e 360 px.** Título da aba "Prateleira · Escola Exemplo de Gestão", topo com **Cursos** e **Prateleira** (esta com `aria-current`), "Mostrando 6 de 6". **Inteligência artificial** deixou Ollama e Midjourney, e **Só os testados**, Ollama. As três ações funcionaram com a área de transferência real (`https://ollama.com`). Sem rolagem horizontal.
4. **Portal desligado.** O visitante em `/prateleira` foi para `/entrar?returnTo=/app/prateleira`, e o aluno conectado, para `/app/prateleira`.
5. **Painel a 1280 px, no claro.** Categoria criada ("Categoria criada."), renomeada ("Categoria salva.") e uma categoria vazia excluída depois da confirmação. Item novo em rascunho ("Item cadastrado.", posição 7), depois editado e publicado ("Item salvo."). Pela alça, arrastar o item novo sobre o primeiro gravou a ordem com ele no topo; **Descer** o devolveu à segunda posição; **Subir** fica desligado na primeira linha e **Descer** na última. A 360 px no escuro, a lista sem rolagem horizontal e **Reordenar** ligado.
6. **Como o Google vê** (`curl -A Googlebot` pelo proxy, `scripts/qa-2-18/googlebot.sh`, com o resultado em `googlebot/seo.json`).

   | Página | Resultado |
   | --- | --- |
   | `/prateleira` | 200, `text/html; charset=utf-8`, título "Prateleira · Escola Exemplo de Gestão", descrição "Prateleira de Escola Exemplo de Gestão." (sem frase de apresentação), `robots` `index,follow`, `canonical` `/prateleira`, Open Graph com título, descrição, `og:url`, `og:type` `website` e a imagem de 1200 × 630, `twitter:card` `summary_large_image`, JSON-LD `ItemList` "Prateleira" com 7 itens que passa no `JSON.parse`, a ilha `#portal-data` com JSON válido, o `h1` "Prateleira" no `portal-static` e os 7 cartões publicados, sem o rascunho, na ordem do painel com os destaques primeiro |
   | `/sitemap.xml` | 200, `application/xml; charset=utf-8`, com `/`, `/prateleira` logo depois e o curso |
   | `/robots.txt` | 200, `Allow: /`, `Disallow: /app/`, `Disallow: /admin/` e o endereço do sitemap |

   Sem JavaScript, a 1280 e 360 px, o `h1` aparece (topo em 124 e 160 px), o `#root` fica escondido, os 7 cartões estão na página e não há rolagem horizontal.
7. **Imagem de compartilhamento.** O `og:image` voltou 200, `image/png`, `public, max-age=31536000, immutable`, com 1200 × 630 lidos do cabeçalho do PNG (17.330 bytes). Conferida a olho: fundo na **Cor da marca**, o nome da instalação, "Prateleira" e "7 itens". O bucket ficou com `share/prateleira-ef87760dc380b1a4.png`.

Ao terminar, o `vite preview` foi parado, o stack `icarus-acesso-qa` foi parado com `supabase stop --no-backup`, que removeu contêineres e volumes, e a rede criada à mão foi removida. O Docker ficou com os mesmos 53 contêineres do começo.

## Pendente

- **Safari.** O filtro por caixa sem foco no clique (o `keepFocus` no estado da navegação, coberto pelo teste novo), o JPEG gerado pelo próprio Safari e o **Baixar logo** não rodaram no Safari; o JPEG foi exercido no Chromium pelo mesmo caminho do otimizador.
- **Supabase hospedado.** Edge `upload`, `portal` e `shelf` publicadas, o `Content-Type` do HTML e do XML entregue pelo Supabase e o `GITHUB_TOKEN` (aqui a `shelf` usou a API pública, sem token).
- **Servidor web.** O bloco do Caddy com `/prateleira` no `@portal_html`, o `@portal_sitemap` com `application/xml` e o domínio `https://opengraph.githubassets.com` no `img-src` da CSP, com `caddy validate` e as conferências por `curl`, numa instalação de ensaio publicada. Também os validadores de Open Graph e o Teste de pesquisa aprimorada do Google, que precisam de URL pública.
- **Recusa ao excluir categoria** que some quando a lista recarrega (resíduo (b) da onda final): segue nas limitações conhecidas do PR, não foi exercida aqui.

## Observações para a revisão

Nenhum defeito do produto foi corrigido nesta verificação além das três correções da ruling.

- **Limite de arquivos da marca com frase genérica.** Ao passar de 10 arquivos por minuto (`app_private.throttle(..., 'brand-asset', 10)` em `app_brand_asset_begin`), o **Salvar** da aba Tela de acesso mostra "Operação não autorizada ou indisponível. Confira os dados e tente novamente.", porque `upload/access.ts` chama a RPC pelo `rpc` comum, que transforma todo `P0001` em 422 genérico. O envio da logo em Plataforma e marca (`upload/brand.ts`) já fazia igual antes desta versão. Trocar por `throttle` levaria a "Muitas tentativas" também as outras recusas da mesma função, então a correção pede separar o código da recusa do limite; fica para decisão.
- **Trava de clique duplo no formulário de entrar.** O formulário de entrar é o mesmo na senha e no código, e a trava de 1 s depois de um envio certo (`settleMs` em `src/ui.tsx`) ignora em silêncio um código enviado menos de 1 s depois de a senha passar. Na `main`, a moldura também não desmontava o formulário, então não é regressão; com digitação humana o prazo não aparece. O mesmo vale para dois envios seguidos de **Adicionar categoria**.
- **Botões do HTML estático.** Em `/prateleira`, o HTML da Edge tem os mesmos botões do React, mas inertes, e o React assume cerca de 370 ms depois do começo da navegação no stack local. Um clique nesse intervalo se perde. É o desenho do estático, feito para quem não roda JavaScript.

## Limitações

- O convite foi disparado pelas mesmas chamadas do Auth admin API que a Edge faz no pagamento, sem passar por um pedido pago.
- O código TOTP veio do `crypto` do Node, e não do `oathtool`.
- Os emails do Mailpit saem com os modelos padrão do Supabase local, em inglês; os modelos da instalação hospedada não fazem parte desta verificação.
- As capturas de página inteira em telas com cabeçalho fixo mostram o cabeçalho, o menu e o link "Pular para o conteúdo" no meio da imagem, porque a captura é feita com a página rolada; nas capturas só da janela, eles ficam no lugar.
- A troca do estático pelo React em `/prateleira` não foi medida quadro a quadro, como foi a do catálogo na 2.17.0.

## Inventário para a readaptação com prefixo `ica_`

Conferido contra `202611300001_access_screen.sql`, `202611300002_shelf.sql` e o banco do stack. A instalação do Tibério tem perfis, então fica no **Clássico** até um admin salvar a aba **Tela de acesso**.

- **Colunas novas em `app_private.installation_brand`.**
  - Da tela de acesso: `access_layout` (`text`, padrão `split`, um de `classic`, `modern`, `split`, `full` e `floating`), `access_flipped` (`boolean`, padrão `false`), `access_title` (`text`, padrão vazio, até 100 caracteres), `access_description` (`text`, padrão vazio, até 300), `access_text_color` (`text`, padrão `white`, `black` ou `white`), `access_background` (`text`, padrão `default`, os oito fundos prontos ou `image`), `access_background_path` (`access/background-<uuid>.png|jpg|webp`), `access_logo_path` (`access/logo-<uuid>.png|webp|svg`) e `access_logo_ratio` (`double precision`).
  - Da Prateleira: `shelf_name` (`text`, padrão `Prateleira`, 1 a 40 caracteres) e `shelf_intro` (`text`, padrão vazio, até 200).
- **Restrições.** `installation_brand_access_image_check` (fundo `image` se e só se houver caminho) e `installation_brand_access_logo_check` (caminho da logo e proporção juntos). `installation_modules_key_check` recriada com `shelf`, e a linha `shelf` desligada em `app_private.installation_modules`.
- **Dado migrado.** A `202611300001` põe `access_layout = 'classic'` se já houver perfil em `public.profiles`.
- **Tabelas novas.** `public.shelf_categories`, com o índice único `shelf_categories_name_key` em `lower(name)`, e `public.shelf_items`, com a coluna gerada `github_repo` (armazenada) e o cache do GitHub em `github_stars`, `github_pushed_at` e `github_checked_at`. As duas com RLS e sem acesso direto de `anon`, `authenticated` e `service_role`.
- **Funções novas.**
  - `app_access_screen_commit(uuid, jsonb, double precision)`, só `service_role`, chamada pela Edge `upload`.
  - `app_private.access_screen_json()` e `app_private.shelf_json(boolean)`, sem `grant` a ninguém.
  - As onze da Prateleira: `app_shelf()`, para `authenticated`; `app_portal_shelf()`, para `anon` e `authenticated`, com comentário `anon-ok`; as sete do painel, `app_admin_shelf`, `app_admin_save_shelf`, `app_admin_save_shelf_category`, `app_admin_delete_shelf_category`, `app_admin_save_shelf_item`, `app_admin_delete_shelf_item` e `app_admin_reorder_shelf`, para `authenticated` com a conferência de admin dentro; e `app_shelf_github_claim()` e `app_shelf_github_save(jsonb)`, só `service_role`, chamadas pela Edge `shelf`.
- **Funções recriadas com a mesma assinatura e os mesmos grants.**
  - Na `202611300001`: `app_brand_asset_begin(uuid, text, text)` (variantes `access_logo` e `access_background`, prefixo `access/`), `app_public_context(text)` (acrescenta `access_screen`) e `app_admin_audit(text, integer)` (rótulo **Tela de acesso**).
  - Na `202611300002`: `app_public_context(text)` (acrescenta `shelf_name`), `app_bootstrap()` (acrescenta `shelf_name` a `settings`), `app_portal_sitemap()` (acrescenta `shelf`) e `app_admin_audit(text, integer)` (rótulos da Prateleira).
- **Funções que `anon` executa.** Conferido no banco: `app_public_context`, `app_certificate` e as cinco do portal, `app_portal_catalog`, `app_portal_course`, `app_portal_lesson`, `app_portal_sitemap` e `app_portal_shelf`.
- **Storage.** O bucket `icarus-brand` passa a aceitar `image/jpeg`; a migration para com erro se o bucket não estiver na configuração esperada. Prefixos novos: `access/` (logo e fundo da tela de acesso) e `share/prateleira-<versão>.png` (imagem de compartilhamento).
- **Limites.** `shelf_github`, 30 rodadas por minuto na instalação, em `rate_limits`. A tela de acesso usa o `brand-asset` que já existia (10 arquivos por minuto por admin).
- **Edge Functions.** `upload` alterada (`kind=access-screen`), `shelf` nova com `verify_jwt = false` e `GITHUB_TOKEN` opcional, e `portal` alterada (`/prateleira`, a imagem dela e o sitemap). `_shared/client.ts` muda só o retorno de `throttle`.
- **Servidor web da instalação do Tibério.** No bloco do Caddy, `/prateleira` e `/prateleira/` no `@portal_html`, o `/sitemap.xml` no matcher próprio `@portal_sitemap` com `Content-Type: application/xml`, e `https://opengraph.githubassets.com` no `img-src` da CSP do frontend.
