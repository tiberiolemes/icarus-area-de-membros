# Verificação da 2.19.0

Registro da Task 4, Step 3, do plano [2026-11-30-cadastro-em-duas-etapas.md](2026-11-30-cadastro-em-duas-etapas.md), que cobre o cadastro em duas etapas, a prévia do site nos itens da Prateleira copiada para o Storage, o JPEG do Safari e as duas correções da 2.18.0 (frase do limite de envio e recusa ao excluir categoria). Feito em 30/nov/2026 sobre o branch `feat/cadastro-e-correcoes`, em `1ec8cc3`, depois da revisão final e da onda de correção. Nenhum defeito do produto apareceu, então nenhuma correção entrou nesta verificação.

## Comandos e resultados

Rodados em sequência sobre `1ec8cc3` pelo script `scripts/qa-2-19/suites.sh`, fora do repositório, com os logs em `artefatos/qa-2-19/suites/`. Todos saíram com código 0.

| Passo | Comando | Resultado |
| --- | --- | --- |
| Tipos | `npm run typecheck` | Sem erros |
| Telas | `npm test` | 91 arquivos e 919 testes passaram (eram 90 e 893 na verificação da 2.18.0) |
| Edge Functions | `node scripts/test-integrations.mjs` | 176 testes passaram e nenhum falhou (Deno 2.9.8; eram 158 na verificação da 2.18.0) |
| Instalador | `node --test scripts/clean-install.test.mjs scripts/local.test.mjs` | 23 testes passaram |
| Instalação limpa do banco | `SUPABASE_PROFILE=supabase supabase --workdir <cópia> db reset` | 78 migrations aplicadas em ordem, de `202611230001` a `202611300003`, e a seed |
| Testes de banco | 54 arquivos `supabase/tests/*.sql` | 0 em todos, 2.370 asserções (eram 53 arquivos e 2.276 na verificação da 2.18.0) |
| Ensaio de atualização | `202611300003` com psql sobre um banco em `202611300002` com itens na Prateleira | Abaixo |
| Build | `npm run build` | Só os três avisos do `qpdf.js` |
| Build da demo | `npm run build:demo` | Só os três avisos do `qpdf.js` |
| Marcadores do `index.html` | `grep -c '<div id="root"></div>' dist/index.html` e `grep -c 'content="noindex,nofollow"' dist/index.html` | 1 e 1 |
| Edge Functions alteradas | `git diff 30ad0fa --stat -- supabase/functions` | Seis arquivos (abaixo) |

Os dois builds avisam que `fs`, `path` e `crypto` foram externalizados para o navegador em `@neslinesli93/qpdf-wasm/dist/qpdf.js`. São os ramos Node do Emscripten, presentes desde a 2.12.0; o branch não muda dependências.

O banco descartável é a cópia `artefatos/qa-2-19/supabase` de `supabase/`, com `project_id` `icarus-cadastro-qa`, portas 5896x e a rede `supabase_network_icarus-cadastro-qa` criada à mão (sub-rede `10.251.140.0/24`), no Supabase CLI 2.109.1. As migrations, os testes e as Edge Functions da cópia foram conferidos idênticos aos do branch com `diff -rq` antes do primeiro reset. Cada teste rodou com `docker exec -i supabase_db_icarus-cadastro-qa psql -X -A -t -v ON_ERROR_STOP=1 -U postgres -d postgres < arquivo` (`scripts/qa-2-19/sql-suite.sh`) e passa quando sai 0; a contagem é a última linha só com número. Os testes de concorrência em Python exigem o ambiente oficial e não rodaram; nenhum deles é desta versão. Os stacks `icarus-courses-local` e `icarus-avaliacoes-qa` não foram tocados.

### Diferença das Edge Functions

`git diff 30ad0fa --stat -- supabase/functions` lista seis arquivos, 201 linhas acrescentadas e 20 removidas.

- `shelf/index.ts` e `shelf/preview.ts` (novo): a prévia do site, com o claim e o save próprios, a lixeira e as defesas de SSRF.
- `portal/html.ts` e `portal/index.ts`: o cartão de `/prateleira` com a imagem copiada, pela mesma origem pública da logo.
- `_shared/client.ts`: a recusa `P0001` "Muitas solicitações. Aguarde um minuto." vira 429 com a frase de limite.
- `_shared/files.ts`: assinatura e tamanho de GIF, usados pela `shelf`. O mapa `formats`, que decide o que a `upload` aceita, não muda.

A pasta `upload` não tem arquivo próprio alterado, mas importa `_shared/client.ts` (a frase do limite) e `_shared/files.ts`. Por isso a publicação continua sendo `upload`, `shelf` e `portal`, como diz o CHANGELOG. As outras Edges que importam `_shared/client.ts` já devolviam 429 pelo `PT429` ou não ramificam no 422, como a revisão final conferiu.

### Testes de banco por arquivo

Só `shelf_preview.sql` é novo nesta versão, e `installation_logo.sql` e `shelf.sql` mudaram sem mudar a contagem. `access_screen.sql` passou de 80 para 85 com as correções finais do PR #34, que já estão na `main`.

| Arquivo | Saída | Asserções |
| --- | --- | --- |
| `access_screen.sql` | 0 | 85 |
| `admin_analytics.sql` | 0 | 58 |
| `admin_operations.sql` | 0 | 56 |
| `admin_review.sql` | 0 | 33 |
| `auth_creation.sql` | 0 | 17 |
| `auto_advance.sql` | 0 | 11 |
| `backend.sql` | 0 | 117 |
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
| `portal_public.sql` | 0 | 84 |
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
| `shelf.sql` (alterado) | 0 | 158 |
| `shelf_preview.sql` (novo) | 0 | 89 |
| `upload_limits.sql` | 0 | 12 |

### Ensaio de atualização

A `202611300003` saiu da pasta da cópia, um `db reset` aplicou as 77 até `202611300002` (o histórico da 2.18.0) e o resto foi como superusuário, pelo psql, como o instalador faz. O script é `scripts/qa-2-19/ensaio.sh` e o log, `artefatos/qa-2-19/ensaio/ensaio.log`.

1. Histórico com 77 versões, a última `202611300002`. Uma pessoa fictícia criada direto em `auth.users` criou um perfil (instalação existente).
2. Prateleira ligada, uma categoria e três itens: um do GitHub com 1.240 estrelas e data, um site publicado (`https://kie.ai`) e um rascunho. `github_due` falso (o GitHub foi consultado agora), e o bucket `icarus-brand` com 512.000 bytes e `{image/png,image/webp,image/svg+xml,image/jpeg}`.
3. **Guarda do bucket.** Com o limite trocado à mão para 600.000, a `202611300003` saiu 3 com "O bucket icarus-brand está com outra configuração. Confira o bucket antes de habilitar a prévia da Prateleira." e nada ficou: nenhuma coluna `preview_*`, sem a lixeira, sem o claim e o bucket como estava.
4. **Migration real.** Com o bucket de volta ao contrato da 2.18.0, saiu 0. O bucket passou a 1.048.576 bytes com `image/gif`. Os itens ficaram iguais, com as estrelas e a data preservadas e `preview_path` e `preview_checked_at` nulos. O DTO trouxe `preview_path: null` nos dois publicados, `github_due` passou a verdadeiro (o site nunca consultado), a lixeira ficou vazia e o gatilho `shelf_item_preview` está ligado (`BEFORE DELETE OR UPDATE`). O módulo continua ligado e o layout da tela de acesso não mudou.
5. **Grants.** `app_shelf_preview_claim()` e `app_shelf_preview_save(jsonb,text[])` só para `service_role`; `app_private.shelf_item_preview()` e `app_private.shelf_json(boolean)` sem execução para `anon`, `authenticated` e `service_role`; a lixeira sem `select` para os três.
6. **Caminho sem arquivo.** Com um caminho de prévia que não existe no bucket, o claim como `service_role` reservou o site e devolveu `"path": null`. Com o portal ligado, `app_portal_shelf()` como `anon` trouxe `preview_path` só no item fora do GitHub, sem o rascunho.

Depois do ensaio, a migration voltou à cópia e um novo `db reset` aplicou as 78. Sem perfis, a instalação limpa nasce na **Tela dividida**.

## Stack local, Edge e navegador

O mesmo projeto descartável subiu com `supabase start -x imgproxy,logflare,vector,supavisor,realtime,studio,postgres-meta`: Postgres, Auth, PostgREST, Kong, Storage, Mailpit e o Edge Runtime com as Edge Functions do branch. Na cópia, e só nela:

- `site_url` em `http://127.0.0.1:8197`, as URLs de retorno de 8197 e 8198, e os limites do Auth mais altos (`email_sent` 100, `sign_in_sign_ups` 300 e `token_verifications` 300), como na 2.18.0.
- **O CAPTCHA do Auth ligado** (`[auth.captcha]` com `provider = "turnstile"` e o segredo de teste público da Cloudflare que sempre aprova). Diferente da 2.18.0, o Auth passou a exigir o token, e cadastro, login, recuperação e reenvio foram com o token do widget. Prova direta: o login pela API sem token voltou 400 `captcha_failed` ("no captcha_token found"), e com o token fictício da Cloudflare chegou à conferência da senha (`artefatos/qa-2-19/captcha/`).
- O `functions/.env` com `APP_ORIGIN`, `ICARUS_MODE=local`, `PORTAL_SHELL_URL` e `ICARUS_PUBLIC_SUPABASE_URL`, sem `GITHUB_TOKEN`. A última faltou na primeira subida (ver Observações) e entrou numa segunda, com os dados preservados.

O frontend foi gerado duas vezes com `vite build` contra o stack (`VITE_SUPABASE_URL=http://127.0.0.1:58961`), numa pasta fora do repositório, e servido por `vite preview`:

- em `127.0.0.1:8197`, com `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA` (sempre passa);
- em `127.0.0.1:8198`, com `3x00000000000000000000FF` (força o desafio interativo).

Nos dois, `ICARUS_PORTAL_EDGE` apontou para a Edge `portal` do stack pelo Kong (`/`, `/prateleira`, `sitemap.xml` e `/portal-arquivos/...` vindos do Edge Runtime), e a `portal` leu o `index.html` por `PORTAL_SHELL_URL=http://host.docker.internal:8197/index.html`, com `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal`. O navegador foi o Chromium headless do Playwright 1.58.0, isolado, sem o perfil do Chrome do Tibério, com `waitUntil: 'load'` e espera explícita; o WebKit 26.0 do mesmo pacote entrou num cadastro completo e no JPEG do Safari. A **Edge `shelf` rodou no Edge Runtime do stack**, sem Deno no host: a máquina tinha 53 contêineres de outros projetos e não houve `WORKER_LIMIT`, só os avisos comuns de duração do isolate.

Contas e conteúdo vieram de `scripts/qa-2-19/setup.mjs`: um admin, um aluno, uma conta para a recuperação, uma com autenticador TOTP e uma sem o onboarding concluído, pelo Auth admin API; a instalação "Escola Exemplo de Gestão" com a cor `#1d4ed8`; os documentos legais publicados (cadastro aberto); um curso; e a Prateleira ligada com duas categorias e cinco itens (Google Flow, Kie.ai, n8n, o repositório `supabase/supabase` e um rascunho). Os scripts ficam em `scripts/qa-2-19/` e as capturas, relatórios JSON e logs em `artefatos/qa-2-19/`, fora do repositório. As capturas citadas abaixo foram abertas e conferidas a olho.

### Cadastro em duas etapas

**Cadastros reais** (`scripts/qa-2-19/cadastro.mjs`, `PARTE=reais`, capturas em `artefatos/qa-2-19/cadastro/reais/`). Em quatro rodadas (Chromium na Tela dividida a 1280 × 800 no claro, no Clássico a 1280 × 800 no claro e no Clássico a 360 × 780 no escuro; WebKit no Clássico a 1280 × 800 no claro), nome, telefone e email na etapa 1, **Continuar**, senha, aceite e marketing na etapa 2, o token do widget e **Criar conta**:

- o `signup` voltou 200, com o token em `gotrue_meta_security` conferido pelo Auth;
- o campo `autocomplete="username"` estava com o email digitado;
- "Confira seu email" apareceu, o Mailpit recebeu "Confirm your email address", e o link levou a `/onboarding` com "Complete seu perfil" e o nome já preenchido, sem rolagem horizontal;
- no banco, o perfil com o nome, o telefone nos metadados, o email confirmado, os dois aceites com marketing e o onboarding pendente.

**Matriz** (`PARTE=matriz`, 100 capturas e `relatorio.json` em `artefatos/qa-2-19/cadastro/matriz/`). Os cinco layouts a 1280 × 800 e 360 × 780, no claro e no escuro, 20 combinações, sem nenhum problema:

- o indicador "Etapa 1 de 2" e "Etapa 2 de 2" com a barra na parte certa;
- nenhum Turnstile na etapa 1 e o token do widget na etapa 2 em todas;
- o **Enter** no email avançou para a etapa 2, com o foco em "Sua senha";
- **Voltar** levou à etapa 1 com nome, telefone e email preservados e o foco em "Seus dados";
- o avançar do navegador devolveu a etapa 2 com a senha, o aceite e o `username` igual ao email; o voltar do navegador levou de novo à etapa 1 com os dados;
- o foco pelo teclado em **Continuar**, **Criar conta** e **Voltar** com `:focus-visible`, contorno sólido de 2 px afastado 3 px, preto no claro e branco no escuro (60 conferências, com recortes `*-foco-*.png`);
- nenhuma rolagem horizontal, o layout e o tema pedidos, nenhum erro de página.

Alturas do documento (`scrollHeight`) com o widget real na etapa 2. A janela é de 800 px a 1280 e de 780 px a 360, então 800 e 780 significam sem rolar. Entre parênteses, o escuro quando difere.

| Layout | Largura | Etapa 1 | Etapa 2 | Largura do formulário | Nome e telefone lado a lado |
| --- | --- | --- | --- | --- | --- |
| Clássico | 1280 | 800 | 800 | 414 | Sim |
| Clássico | 360 | 780 | 780 | 278 | Não |
| Moderno | 1280 | 800 | 800 | 336 | Não |
| Moderno | 360 | 835 (837) | 841 (843) | 328 | Não |
| Tela dividida | 1280 | 800 | 800 | 336 | Não |
| Tela dividida | 360 | 835 (837) | 841 (843) | 328 | Não |
| Tela cheia | 1280 | 800 | 800 | 336 | Não |
| Tela cheia | 360 | 835 (837) | 841 (843) | 328 | Não |
| Flutuante | 1280 | 800 | 800 | 360 | Não |
| Flutuante | 360 | 835 (837) | 841 (843) | 328 | Não |

A 1280 × 800, as duas etapas cabem sem rolar nos cinco layouts; o formulário termina em 581 e 644 px nos quatro com lado visual, e o cartão do Flutuante tem 716 e 722 px. A 360 × 780, o Clássico não rola e os outros quatro rolam de 55 a 63 px; antes da versão, o Flutuante de produção tinha 1.190 px a 1280 e 1.267 px a 360. Nome e telefone ficam lado a lado só no Clássico do computador, pela regra de 200 px por campo mantida no ruling da Task 1, o que precisa constar no PR.

**Criar conta antes do token** (`scripts/qa-2-19/cadastro-desafio.mjs`, build em 8198, capturas em `artefatos/qa-2-19/cadastro/desafio/`). Na Tela dividida a 1280 × 800, o widget mostrou "Confirme que é humano". Com a senha e o aceite preenchidos e o desafio por resolver, **Criar conta**, cerca de 3 s depois do **Continuar**, mostrou "Revise o envio" com "Conclua a verificação de segurança e tente novamente. Se ela não aparecer, recarregue a página." e o foco no aviso. A senha e o aceite ficaram, `turnstile.reset` foi chamado 0 vez (contado por um embrulho posto depois de o widget aparecer) e nenhum pedido foi ao `/auth/v1/signup`. Depois, o clique na caixa do desafio (pela posição, porque ela fica num shadow root fechado dentro do iframe) trouxe o token, **Criar conta** levou ao `signup` 200, "Confira seu email" apareceu, e o link do Mailpit levou a `/onboarding`.

### Outras telas de acesso, iguais à 2.18.0

Em `scripts/qa-2-19/acesso.mjs`, com as capturas em `artefatos/qa-2-19/acesso/`.

- **Comparação com a 2.18.0.** Entrar, esqueci a senha, confirmar email, link inválido (`/auth/callback` com `error_description`), nova senha, primeira senha do convite e código de segurança, no **Clássico** e na **Tela dividida**, a 1280 e 360 px no claro, com os mesmos textos, fundos, janelas e jeito de captura da matriz da 2.18.0. As 28 capturas ficaram idênticas às de `artefatos/qa-2-18/acesso/`: 0 pixel com diferença acima de 24 em algum canal, inclusive na caixa do Turnstile. Nenhuma delas tem `.signup-form`.
- **Fluxos concluídos, nos dois layouts.**
  - Entrar com senha levou a `/app/cursos`.
  - Esqueci a senha mandou "Reset your password"; o link abriu a nova senha, salvar levou a `/app/cursos` e a senha nova valeu num login do zero.
  - Confirmar email: um cadastro pendente feito pela API do Auth, o reenvio pela tela ("Se houver uma confirmação pendente..."), "Confirm your email address" no Mailpit e o link que confirmou e entrou na área (primeira rota depois do callback: `/app/cursos`).
  - Primeira senha do convite (as mesmas duas chamadas do Auth admin API que a Edge faz no pagamento): "You've been invited", a senha definida levou a `/onboarding` e `password_setup_required` ficou falso.
  - Código de segurança: a senha certa da conta com TOTP abriu a tela do código, o código de uma janela nova deu `verify` 200 e a sessão entrou em `/app/cursos` com `aal2`.

### Prateleira com a prévia do site

Em `scripts/qa-2-19/prateleira.mjs`, com as capturas e o `relatorio.json` em `artefatos/qa-2-19/prateleira/`. O portal e a Prateleira ligados, sem nenhum arquivo em `shelf/` antes.

1. **Primeira rodada, pelo Edge Runtime.** O aluno abriu `/app/prateleira` com tudo vencido; a página chamou a Edge `shelf`, que respondeu 200 `{"updated":4}` em cerca de 2 s. O bucket ganhou as três cópias, todas servidas com 200 e `image/png` pela URL pública do Storage:
   - Google Flow (`https://labs.google/flow/about`): PNG de 1200 × 627, 225.807 bytes;
   - Kie.ai (`https://kie.ai`): PNG de 834 × 834, 52.959 bytes;
   - n8n (`https://n8n.io`): PNG de 1200 × 630, 14.277 bytes.

   O Supabase ganhou 115.658 estrelas, e `github_due` ficou falso.
2. **Depois de recarregar.** O membro a 1280 e 360 px, no claro e no escuro, e o visitante em `/prateleira` a 1280 e 360 no claro e a 360 no escuro: os três cartões de site com a cópia do Storage carregada no quadro 2:1 (410 × 205 no membro a 1280, 334 × 167 no visitante a 1280 e 286 × 143 a 360), o do GitHub com `opengraph.githubassets.com`, e nenhuma rolagem horizontal. A imagem quadrada do Kie.ai sai cortada no 2:1, como o desenho aceita.
3. **Como o Google vê.** `curl -A Googlebot` em `/prateleira` voltou 200, `text/html; charset=utf-8`, `robots` `index,follow`, o JSON-LD, e os mesmos `img src` do React: as três URLs do Storage e a do GitHub.
4. **Troca de link e exclusão pelo painel.** O admin renomeou o Kie.ai para Excalidraw, com o link `https://excalidraw.com` ("Item salvo."). Na hora, o item ficou sem prévia e sem consulta, o arquivo antigo foi para a lixeira e `github_due` passou a verdadeiro. Depois, excluiu o Google Flow, e o arquivo dele foi para a lixeira.
5. **Rodada seguinte.** A visita do aluno levou à Edge, que respondeu 200 `{"updated":1}`. Os dois arquivos antigos saíram do bucket (a URL pública passou a 400) e a lixeira esvaziou. O Excalidraw ganhou um PNG de 1200 × 675 (74.022 bytes), e o n8n manteve o mesmo arquivo. A página recarregada e o HTML do Googlebot mostraram Excalidraw, n8n e Supabase com os `src` novos.

### Correções da 2.18.0

Em `scripts/qa-2-19/painel.mjs`, com as capturas em `artefatos/qa-2-19/painel/`.

- **Frase do limite de envio.** Uma logo SVG pela aba **Tela de acesso** gravou normalmente e somou 2 no contador `brand-asset` (a prévia limpa pela Edge e o **Salvar**). Com o contador do minuto em 10, posto à mão também no minuto seguinte, a 11ª chamada recusou com 429 `RATE_LIMITED` nos dois caminhos:
  - na escolha da logo SVG, a frase "Muitas tentativas. Aguarde um minuto e tente novamente." apareceu sob a logo e o **Salvar** ficou desligado;
  - no **Salvar** com uma imagem de fundo, "Revise o envio" com a mesma frase, e o foco no aviso.

  Nos dois, o banco e o bucket não mudaram. Na 2.18.0, a frase era a genérica "Operação não autorizada ou indisponível".
- **Recusa ao excluir categoria.** A categoria "Categoria QA" foi criada pelo painel ("Categoria criada."). Um item foi gravado nela direto no banco, como se viesse de outra aba, antes do clique. **Excluir** pediu "Excluir a categoria Categoria QA?" e, confirmado, mostrou "Esta categoria tem itens. Mude esses itens de categoria antes de excluir." na linha da categoria. O aviso continuou à vista depois de a lista recarregar, com "1 item" e sem o botão **Excluir**, com o foco nele, e a categoria ficou no banco.

### JPEG do Safari no WebKit

Em `scripts/qa-2-19/safari-jpeg.mjs`, com o resultado em `artefatos/qa-2-19/safari-jpeg/`. No WebKit 26.0 do Playwright, o canvas devolve PNG para `image/webp`, como o Safari, então o otimizador usa JPEG. O script gerou no próprio WebKit um fundo de 1920 × 1600 (PNG de 4.975.252 bytes) que, na melhor área, dá 840.314 bytes em JPEG 0,8, 685.123 em 0,7 e 475.372 em 0,6. Pela aba **Tela de acesso**, o fundo foi aceito e **Salvar** gravou `access/background-<id>.jpg` com `image/jpeg` e 475.372 bytes no bucket. Ou seja, só coube pela passada nova de 0,7 e 0,6.

### Limpeza

Ao terminar, os dois `vite preview` foram parados, o stack `icarus-cadastro-qa` foi parado com `supabase stop --no-backup`, que removeu contêineres e volumes, e a rede criada à mão foi removida. O Docker ficou com os mesmos 53 contêineres do começo.

## Matriz de cobertura

| Item | Onde | Resultado |
| --- | --- | --- |
| Cadastro real com Turnstile e CAPTCHA do Auth | Tela dividida e Clássico (Chromium), Clássico (WebKit) | Passou, até o onboarding |
| Altura das duas etapas | Cinco layouts, 1280 × 800 e 360 × 780, claro e escuro | Sem rolar a 1280; 360 na tabela |
| Foco visível em Continuar, Criar conta e Voltar | As 20 combinações | Passou |
| Voltar, voltar e avançar do navegador, Enter na etapa 1 | As 20 combinações | Passou |
| Criar conta antes do token | Tela dividida, desafio interativo | Senha e widget mantidos, recusa local; depois o cadastro seguiu |
| Entrar, esqueci a senha, confirmar email, primeira senha, código | Clássico e Tela dividida | Iguais à 2.18.0 pixel a pixel; fluxos concluídos |
| Prévia do site copiada para o Storage | Membro e visitante, 1280 e 360, claro e escuro; Googlebot | Passou; arquivos antigos saem na rodada seguinte |
| Item do GitHub | As mesmas páginas | Prévia do GitHub, como antes |
| Frase do limite de envio | Tela de acesso, logo e fundo | Passou |
| Recusa ao excluir categoria | Prateleira do painel | Passou |
| JPEG do Safari | WebKit | Passou, com a passada de 0,6 |

## O que não ficou provado

- **Safari de verdade.** O WebKit do Playwright imita o Safari no canvas, mas não é o Safari do macOS nem do iPhone. A matriz de alturas e foco rodou só no Chromium.
- **Clique em menos de 1 s depois do Continuar.** A trava de clique duplo ignora esse clique em silêncio (registrado no ledger da Task 1); o clique antes do token foi feito depois dela.
- **Email editado e avançar do navegador** (o `username` com o email novo, correção M3 da onda final): coberto pelo teste de tela, não repetido no navegador.
- **Chaves de produção do Turnstile.** Só as de teste da Cloudflare, no widget e no Auth.
- **Supabase hospedado e servidor web.** Edges `upload`, `shelf` e `portal` publicadas, a CSP com o Storage em `img-src`, os sites que bloqueiam pedidos vindos de nuvem e os modelos de email da instalação. Os emails do Mailpit saem com os modelos padrão do Supabase local, em inglês.
- **Nome público que resolve para IP interno** na Edge `shelf`, deixado de fora pelo ruling da Task 2 e escrito em `docs/operations.md`.
- **Concorrência.** Os testes em Python exigem o Docker dedicado do instalador.

## Observações para a revisão

Nenhum defeito do produto foi encontrado nem corrigido nesta verificação.

- **URL pública do Supabase no ambiente da Edge.** Na primeira subida, o `functions/.env` da cópia não tinha `ICARUS_PUBLIC_SUPABASE_URL`, como também não tinha na verificação da 2.18.0. O React mostrou as prévias, mas o HTML da Edge `portal` saiu sem a imagem dos sites: dentro do contêiner, `SUPABASE_URL` é `http://kong:8000`, e `brandUrl` só aceita a origem pública (https, ou loopback no modo local). Com a variável, que `docs/operations.md` e `scripts/local.mjs` já põem na configuração mínima, o HTML trouxe os mesmos `src`. A rodada sem ela está em `artefatos/qa-2-19/prateleira-sem-url-publica/`. No Supabase hospedado, `SUPABASE_URL` já é https. Numa instalação própria em que a Edge só enxerga o endereço interno, falta de `SUPABASE_PUBLIC_URL` ou `ICARUS_PUBLIC_SUPABASE_URL` tira a prévia (e a logo) do HTML para buscadores, sem erro visível.
- **Botão "Sair e usar outra conta" no onboarding com tema escuro.** Com o tema escuro forçado, o botão do fim do onboarding fica com texto `rgb(229, 226, 225)` sobre fundo branco. Vem de `src/pages/access.tsx:1029`, de 25/nov, fora deste branch, e só aparece com o tema escuro antes de concluir o onboarding, o que uma conta nova não tem. Fica para decisão.
- **Nome e telefone lado a lado** só no Clássico do computador, como o ruling da Task 1 decidiu levar ao Tibério.

## Inventário para a readaptação com prefixo `ica_`

Conferido contra `202611300003_shelf_preview.sql` e o banco do stack. Na instalação com prefixo, `public.shelf_items` é `public.ica_shelf_items` e `app_private` é `ica_private`; as restrições com nome automático mudam de nome junto com a tabela.

- **Colunas novas em `public.shelf_items`.** `preview_path` (`text`, com `shelf_items_preview_path_check`: `^shelf/[0-9a-f]{16}-[0-9a-f]{8}\.(png|jpg|webp|gif)$`) e `preview_checked_at` (`timestamptz`), as duas nulas por padrão.
- **Tabela nova.** `app_private.shelf_preview_trash`, com `path` (`text`, chave primária, `shelf_preview_trash_path_check` com o mesmo formato) e `tried_at` (`timestamptz`). RLS ligada e `revoke all` de `public`, `anon`, `authenticated` e `service_role`.
- **Gatilho novo.** `shelf_item_preview`, `before update or delete` em `public.shelf_items`, para cada linha, chamando `app_private.shelf_item_preview()` (plpgsql, `search_path = ''`, sem `security definer`, execução revogada de `public`, `anon`, `authenticated` e `service_role`). Link novo zera a prévia e a consulta; o caminho que sai da linha vai para a lixeira.
- **Função recriada.** `app_private.shelf_json(boolean)`, a partir de `202611300002_shelf.sql`: o item ganha `preview_path` (só fora do GitHub) e `github_due` passa a cobrir também a prévia vencida e a lixeira por apagar. Sem `grant` a ninguém, como antes.
- **Funções novas.** `public.app_shelf_preview_claim()` (`jsonb`) e `public.app_shelf_preview_save(jsonb, text[] default '{}')` (`integer`), as duas `security definer` com `search_path = ''`, revogadas de `public`, `anon`, `authenticated` e `service_role` e com `grant execute` só a `service_role`, chamadas pela Edge `shelf`. O claim lê `storage.objects` do bucket `icarus-brand` (arquivo sem item e caminho sem arquivo) e usa o limite `shelf_preview`, 30 rodadas por minuto na instalação, em `rate_limits`.
- **Funções que `anon` executa.** Iguais às da 2.18.0, conferido no banco: `app_public_context`, `app_certificate`, `app_portal_catalog`, `app_portal_course`, `app_portal_lesson`, `app_portal_sitemap` e `app_portal_shelf`.
- **Storage.** O bucket `icarus-brand` passa de 512.000 para 1.048.576 bytes e aceita `image/gif`. A migration só atualiza a configuração esperada da 2.18.0 e para com erro se o bucket estiver diferente. Prefixo novo: `shelf/<16 hex do SHA-256>-<8 hex>.<png|jpg|webp|gif>`, gravado só pela Edge `shelf`. O limite de 500 KB do painel continua na Edge `upload`.
- **Edge Functions.** `shelf` alterada (prévia do site, pedidos https de saída para os sites, gravação em `icarus-brand/shelf/`, `verify_jwt = false` como antes); `portal` alterada (a imagem do cartão pela URL pública do Storage, que depende de `SUPABASE_PUBLIC_URL` ou `ICARUS_PUBLIC_SUPABASE_URL` quando `SUPABASE_URL` é interno); `upload` sem arquivo próprio alterado, mas republicada pelo `_shared/client.ts` (frase do limite) e pelo `_shared/files.ts`.
- **Servidor web.** Nada novo: a cópia vem da origem do Storage, que a CSP já libera em `img-src`.
