# Verificação da 2.14.0

Registro da Task 8 do plano [2026-11-28-avaliacoes.md](2026-11-28-avaliacoes.md), feito em 28/nov/2026 sobre o branch com as tarefas 1 a 7 integradas (`2763dc8`), já com a versão 2.14.0, o CHANGELOG e o guia de operação atualizados. O contrato já tinha sido atualizado em cada tarefa e bate com as cinco migrations.

Os números abaixo são os da Task 8. Os finais, depois das correções da revisão final, estão em [Correções da revisão final](#correções-da-revisão-final).

## Comandos e resultados

Rodados em sequência. Todos saíram com código 0.

| Passo | Comando | Saída | Resultado |
| --- | --- | --- | --- |
| Tipos | `npm run typecheck` | 0 | Sem erros |
| Telas | `npm test` | 0 | 74 arquivos e 690 testes passaram (eram 70 e 646 na 2.13.0) |
| Edge Functions | `node scripts/test-integrations.mjs` | 0 | 97 testes passaram e nenhum falhou (Deno 2.9.8) |
| Instalador | `node --test scripts/clean-install.test.mjs scripts/local.test.mjs` | 0 | 23 testes passaram |
| Instalação limpa do banco | `SUPABASE_PROFILE=supabase supabase --workdir <cópia> db reset --local` | 0 | 72 migrations aplicadas em ordem, de `202611230001` a `202611290005`, e a seed |
| Testes de banco | 48 arquivos `supabase/tests/*.sql` | 0 em todos | 1.842 asserções |
| Concorrência das avaliações | `ICARUS_DB_CONTAINER=supabase_db_icarus-avaliacoes-qa python3 supabase/tests/rating_concurrency.py` | 0 | 3 corridas (normal, com rollback e na virada do minuto), cada uma com uma avaliação e um ponto |
| Build | `npm run build` | 0 | Só os três avisos do `qpdf.js` (abaixo) |
| Build da demo | `npm run build:demo` | 0 | Só os três avisos do `qpdf.js` |
| Edge Functions alteradas | `git diff c0c79df..HEAD --stat -- supabase/functions` | 0 | Nenhuma |

Os dois builds avisam que `fs`, `path` e `crypto` foram externalizados para o navegador em `@neslinesli93/qpdf-wasm/dist/qpdf.js`. São os ramos Node do Emscripten, presentes desde a 2.12.0; o branch não muda dependências.

O banco descartável é a cópia `artefatos/qa-2-14` de `supabase/`, com `project_id` `icarus-avaliacoes-qa` e portas 5874x, no Supabase CLI 2.109.1. Antes do reset, as migrations, os testes e a seed do branch foram copiados por cima dos da cópia. Cada teste rodou com `docker exec -i <container> psql -X -A -t -v ON_ERROR_STOP=1 -U postgres -d postgres < arquivo` e passa quando sai 0 e a última linha só com número é a contagem de asserções. Os outros cinco testes de concorrência em Python (`catalog_launch_concurrency.py`, `certificate_profile_lock_concurrency.py`, `outbox_concurrency.py`, `post_archive_concurrency.py` e `ranking_concurrency.py`) exigem o ambiente oficial e não rodaram aqui.

### Testes de banco por arquivo

Os cinco arquivos novos somam 166 asserções. `ranking.sql` e `podcast_watch_export.sql` mudaram no branch e mantêm a contagem da 2.13.0.

| Arquivo | Saída | Asserções |
| --- | --- | --- |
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
| `podcast_watch_export.sql` | 0 | 15 |
| `podcasts.sql` | 0 | 38 |
| `post_archive.sql` | 0 | 86 |
| `post_edit_image.sql` | 0 | 42 |
| `ranking.sql` | 0 | 44 |
| `rating_admin.sql` (novo) | 0 | 42 |
| `rating_prompts.sql` (novo) | 0 | 36 |
| `rating_public.sql` (novo) | 0 | 22 |
| `rating_ranking.sql` (novo) | 0 | 16 |
| `ratings.sql` (novo) | 0 | 50 |
| `remember_session.sql` | 0 | 27 |
| `security_retention.sql` | 0 | 20 |
| `session_rpcs_volatile.sql` | 0 | 1 |
| `upload_limits.sql` | 0 | 12 |

## Navegador

O frontend real (`npx vite --host 127.0.0.1 --port 8093 --strictPort`, com `VITE_SUPABASE_URL` e a chave anônima local) rodou contra o stack local da mesma cópia, num Chromium isolado do Playwright, sem o perfil do Chrome do Tibério. O stack subiu com `supabase start -x edge-runtime,imgproxy,logflare,vector,supavisor,realtime,studio,postgres-meta`, ou seja, Postgres, Auth, PostgREST, Kong, Storage e Mailpit, sem o Edge Runtime. As avaliações não usam Edge Function.

Sem o Edge Runtime, o Kong responde 503 às funções. O que o frontend faz com isso:

- A consulta ao Gravatar depois da entrada (`upload`, ação `gravatar`) recebe 503 e a tela segue sem aviso, com a imagem padrão.
- A aula em vídeo pede a URL à função `media` e mostra "O servidor não retornou um vídeo autorizado. Procure o suporte.". Só no passo da contagem, o Playwright respondeu a `media` com uma URL local sem vídeo, para o player aparecer, e disparou o evento `ended` no `<video>`. Todo o resto passou pelo Auth, pelo PostgREST e pelo banco de verdade.

Contas e conteúdo foram criados por `artefatos/qa-2-14/task-8/real-stack/setup.mjs`: um admin e quatro alunos pelo Auth admin API, com os dados de empresa que o onboarding exige; o "Curso de avaliações QA" com um módulo e quatro aulas obrigatórias (a 1.2 em vídeo); o "Encontro QA de avaliações", publicado, que terminou 2 horas antes; e quatro alunos de apoio com avaliações do curso (5, 4, 5 e 4 estrelas) gravadas direto na tabela, para a média pública chegar a 5 avaliações com o primeiro aluno. A presença no encontro foi gravada por SQL na hora do passo. Cada combinação de largura e tema usou um aluno novo, com o tema salvo no perfil; o admin foi o mesmo, com o tema da combinação. As 92 capturas e os relatórios JSON ficam em `artefatos/qa-2-14/task-8/`, fora do repositório.

| Combinação | Aluno | Média no fim | Depoimentos na página do curso |
| --- | --- | --- | --- |
| 1280 px, claro | Ana Souza | 4,6 · 5 avaliações | Ana S. |
| 1280 px, escuro | Bruno Lima | 4,7 · 6 avaliações | Bruno L., Ana S. |
| 360 px, claro | Carla Dias | 4,7 · 7 avaliações | Carla D., Bruno L., Ana S. |
| 360 px, escuro | Diego Rocha | 4,8 · 8 avaliações | Diego R., Carla D., Bruno L., Ana S. |

O resultado foi o mesmo nas quatro combinações, salvo onde está indicado.

1. **Entrada.** A tela inicial abriu sem convite, com o curso em 0%.
2. **Avaliar a aula.** Antes da conclusão, a aula 1.1 não mostra **Avalie esta aula**. Depois de **Marcar como concluída**, o bloco aparece; 4 estrelas com comentário e **Enviar avaliação** mostraram "Avaliação enviada.". No banco, a avaliação ficou com 4 estrelas e o comentário, e o ranking ganhou um evento `rating_lesson`. O admin, na mesma aula, não vê o bloco.
3. **Sem convite antes dos 30%.** Com 1 de 4 aulas (25%), o catálogo abriu sem convite.
4. **Contagem do avanço automático.** Na aula 1.2, com **Avançar para a próxima aula automaticamente** ligado, o fim do vídeo concluiu a aula e mostrou "Próxima aula em 5 segundos" com **Ir agora**, **Cancelar** e as estrelas de **Avalie esta aula**. Cinco estrelas gravaram a nota sem cancelar a contagem, com "Avaliação enviada." ao lado, e a tela foi para a aula 1.3. Quadros da combinação 1280 px clara, em milissegundos desde o aparecimento da contagem: 0 "5 segundos"; 77 com "Avaliação enviada."; 1.016 "4 segundos"; 1.956 "4 segundos"; 2.904 "3 segundos"; 3.846 "2 segundos"; 4.791 "1 segundo"; 5.733 já na aula 1.3. A 360 px escuro, a mesma sequência, com a aula 1.3 aos 5.634 ms. No banco, a nota de 5 estrelas ficou com comentário vazio.
5. **Convite dos 30%.** Da aula 1.3, **Voltar ao módulo** (navegação dentro do app, sem recarregar) abriu "Como está sendo o curso?", com o nome do curso no cabeçalho escuro, "Leva 5 segundos e ajuda muito.", "Toque nas estrelas para dar sua nota.", o aviso de depoimento, **Enviar avaliação** e **Pular**. **Pular** gravou a dispensa `course_30`, e a página do curso recarregada não mostrou o convite de novo.
6. **Botão do curso.** A página do curso mostra **Avaliar curso** abaixo de **Continuar**. O diálogo "Avaliação do curso" tem o aviso "Seu comentário pode aparecer como depoimento na página do curso, com seu primeiro nome e a inicial do sobrenome.". Com 4 estrelas e comentário, "Avaliação enviada."; fechado o diálogo, o botão virou **Editar avaliação**. No banco, 4 estrelas e um evento `rating_course`.
7. **Convite da conclusão.** Concluídas as aulas 1.3 e 1.4 (o botão levou direto da 1.3 à 1.4, com o avanço ligado), **Voltar ao módulo** abriu "Como foi o curso?" com as 4 estrelas e o comentário já preenchidos. Mudar para 5 estrelas e enviar atualizou a nota para 5, e o ranking continuou com um só evento `rating_course`.
8. **Encontro.** Com a presença gravada, a tela inicial abriu "Como foi o encontro?", sem o aviso de depoimento. Cinco estrelas com comentário gravaram a avaliação e um evento `rating_event`. A visita seguinte ao catálogo não mostrou outro convite.
9. **Ranking.** O aluno ficou em 1º lugar com 49 pontos (4 aulas × 8, 2 avaliações de aula × 2, curso 10 e encontro 3), e as regras mostram **Avaliar uma aula** +2 pontos, **Avaliar um encontro** +3 pontos e **Avaliar um curso** +10 pontos. Da segunda combinação em diante, "1º lugar (empate) · 49 pontos".
10. **Painel e depoimento.** Em **Avaliações**, como admin, o filtro Tipo em Cursos mostrou a média, o total e a distribuição (na combinação 1, "4,6 de 5 estrelas", 5 avaliações, três de 5 estrelas e duas de 4). Ligar **Mostrar como depoimento** no comentário do aluno deixou o interruptor marcado, gravou `featured` e um evento `feature` em `audit_events` (1 a 4, uma por combinação).
11. **Catálogo e página do curso.** O cartão da vitrine e a página do curso mostram a estrela com a média e a contagem da tabela acima, e o leitor de tela recebe "Nota 4,6 de 5, 5 avaliações". A página do curso mostra "O que dizem os alunos" com os depoimentos marcados, do mais recente ao mais antigo, com o primeiro nome e a inicial do sobrenome.
12. **Largura.** Sem rolagem horizontal a 360 px no início, na aula, nos convites, na página do curso, no ranking, no painel de avaliações e no catálogo (`scrollWidth - clientWidth` igual a 0 em todas).

Não houve erro de página. Os erros de console foram as respostas 503 das funções ausentes e, em duas entradas, 504 do Auth (abaixo).

### Ambiente

O DNS interno da Docker desta máquina, com cerca de 70 containers de outros projetos, às vezes esgota o tempo, e o Auth responde 504 ao login depois de 10 s. O roteiro tenta entrar de novo; foram de 1 a 3 tentativas por entrada. Na primeira passada das combinações 1280 px escura e 360 px clara, a gravação da nota na contagem só voltou depois que a contagem já tinha levado à aula 1.3. A nota ficou gravada, mas o aviso "Avaliação enviada." não aparece na aula seguinte. Com a aula 1.2 desses dois alunos zerada, o passo foi repetido e passou, com `app_rate` respondendo em 1.410 ms e 1.069 ms (77 ms na combinação 1). As capturas da repetição têm "repeticao" no nome.

Ao terminar, o Vite e o stack foram parados, o banco voltou a subir sozinho (`db start`) e um `db reset` apagou os dados de QA, deixando as 72 migrations e a seed.

## Defeitos encontrados

Nenhum defeito novo. Nada foi corrigido nesta tarefa.

- A 360 × 760 px, **Pular** do convite de curso fica fora da área visível do diálogo e só aparece rolando dentro dele (capturas `c3-360-claro-05-convite-30.png` e `c4-360-escuro-12-convite-30.png`). É o menor adiado da Task 7.
- Observação para a revisão. Se a gravação da nota na contagem voltar depois de a tela já ter ido para a próxima aula, nem o "Avaliação enviada." nem um erro aparecem para o aluno (`src/pages/learning.tsx`, linhas 699 e 701, que só atualizam a tela se a aula ainda for a mesma). Com sucesso, a nota aparece ao voltar à aula; com falha, o aluno não fica sabendo. O desenho aceita perder a nota da contagem sem cancelar o avanço, então isso foi registrado, não tratado como defeito.

## Limitações

- O fim de vídeo do Bunny e do YouTube não foi exercido. A contagem foi disparada pelo evento `ended` num `<video>` com a função `media` respondida pelo Playwright. Os dois provedores estão cobertos pelo Vitest desde a 2.13.0.
- O convite de encontro foi provado com presença confirmada. A outra porta, o pedido do link da sala que grava `live_event_joins`, ficou só nos testes de banco (`ratings.sql` e `rating_prompts.sql`), porque o encontro de QA já tinha terminado.
- As avaliações dos quatro alunos de apoio foram gravadas direto na tabela, sem passar pelas regras de `app_rate`.
- O instrutor no painel, o módulo Encontros desligado, a média sem alunos suspensos, equipe e contas de demonstração, a recusa de "O comentário mudou. Confira o texto novo." e a cascata da exclusão definitiva ficaram nos testes de banco e de tela, não no navegador.
- O modo demo não foi percorrido, porque o stack local real rodou.

## Correções da revisão final

Rodada de 28/nov/2026 sobre `e83794d`, com as correções pedidas na revisão final do branch (`.superpowers/sdd/2026-11-28-avaliacoes/final-review.md` e as decisões do coordenador). As cinco migrations, ainda não publicadas, foram editadas no lugar; cada função recriada continua igual à última definição anterior, mais a mudança.

| Commit | Correção |
| --- | --- |
| `a101497` | Conclusão do curso pela contagem exata das obrigatórias (`completed_required_lessons` em `course_json`), que dispara o convite `course_done` e também libera avaliar o curso abaixo de 30% das aulas, em `app_rate`, `app_rating_prompt`, no botão da página do curso e na demo |
| `389573d` | A prévia da exclusão definitiva (`app_admin_delete_preview`, recriada na `202611290002`) conta as avaliações das aulas, e o artigo da exclusão diz que a aula leva as avaliações e os pontos delas |
| `b712dc1` | O export LGPD traz `rating_prompt_dismissals` (`app_export_data` recriada na `202611290003`) |
| `c91b009` | Índices por aluno em `ratings` e `live_event_joins` |
| `9bc465c` | O painel de avaliações exclui aluno suspenso, no banco e na demo; a demo mostra no ranking aula 8 e certificado 15 |
| `031f724` | Na contagem do avanço automático, a falha de um clique antigo não apaga o resultado do clique seguinte |
| `b95397c` | Convite no desenho da referência, com **Enviar avaliação** e **Pular** visíveis a 360 × 760 |

### Comandos e resultados finais

Todos saíram com código 0.

| Passo | Comando | Resultado |
| --- | --- | --- |
| Tipos | `npm run typecheck` | Sem erros |
| Telas | `npm test` | 75 arquivos e 698 testes passaram (eram 74 e 690 na Task 8) |
| Edge Functions | `node scripts/test-integrations.mjs` | 97 testes passaram |
| Instalador | `node --test scripts/clean-install.test.mjs scripts/local.test.mjs` | 23 testes passaram |
| Instalação limpa do banco | `SUPABASE_PROFILE=supabase supabase --workdir <cópia> db reset --db-url postgresql://postgres:postgres@127.0.0.1:58742/postgres` | 72 migrations aplicadas em ordem, de `202611230001` a `202611290005`, e a seed |
| Testes de banco | 48 arquivos `supabase/tests/*.sql` | 1.855 asserções (eram 1.842 na Task 8) |
| Concorrência das avaliações | `ICARUS_DB_CONTAINER=supabase_db_icarus-avaliacoes-qa python3 supabase/tests/rating_concurrency.py` | 3 corridas, cada uma com uma avaliação e um ponto |
| Build | `npm run build` | Só os três avisos do `qpdf.js` |
| Build da demo | `npm run build:demo` | Só os três avisos do `qpdf.js` |

Mudaram de contagem dois arquivos de banco, e os demais ficaram iguais à tabela da Task 8. Os cinco arquivos novos somam 179 asserções.

| Arquivo | Task 8 | Final | O que entrou |
| --- | --- | --- | --- |
| `rating_prompts.sql` | 36 | 48 | Curso com 10 aulas e 2 obrigatórias concluídas convida na conclusão e aceita a avaliação; 199 de 200 obrigatórias não é a conclusão e segue o convite dos 30%; `course_json` traz a contagem exata; export com as dispensas do titular |
| `rating_ranking.sql` | 16 | 17 | A prévia da exclusão da aula conta as avaliações dela; grants da prévia recriada |

`content_delete.sql` (47), `rating_admin.sql` (42), `ranking.sql` (44) e `podcast_watch_export.sql` (15) mudaram sem mudar a contagem: a prévia esperada ganhou `ratings`, o aluno suspenso passou a sair do painel e o contrato anterior do export desconta também `rating_prompt_dismissals`.

No Vitest, os testes novos ou estendidos são `src/rating-invite.test.tsx` (botão do curso na conclusão com 2 de 10 aulas), `src/admin-delete.test.tsx` (resumo com as avaliações), `src/demo-content-delete.test.ts` (prévia da demo com as avaliações), `src/demo-ratings.test.ts` (novo: pesos do ranking e painel sem aluno suspenso na demo) e `src/lesson-auto-advance.test.tsx` (falha seguida de sucesso na contagem, falha do último clique e resposta que chega depois do avanço).

### Demo publicada

O build de `npm run build:demo` foi servido como site estático em `127.0.0.1` e percorrido num Chromium isolado do Playwright, como aluno e depois como admin na mesma aba, a 1280 px claro e a 360 px escuro, mais o convite a 360 × 760 e 1280 × 800 nos dois temas. As 18 capturas e os relatórios JSON ficam em `artefatos/qa-2-14/fix-final/`, fora do repositório, junto da de 360 × 600 (`convite-360x600-claro-acoes-presas.png`, do mesmo build) e da captura de antes da correção (`antes-convite-360x760-claro.png`, feita com `npx vite --mode demo`).

1. **Convite dos 30%.** A aluna da demo entra com 1 de 3 aulas e o convite abre na primeira tela, com o cabeçalho escuro centralizado, a pergunta à esquerda, as estrelas e a legenda ao centro, **Enviar avaliação** na largura toda e **Pular** como link abaixo. A 360 × 760 o diálogo inteiro cabe (629 px de 629 no claro, 635 de 635 no escuro), e os dois botões ficam visíveis sem rolar; antes, o conteúdo tinha 729 px numa janela de 646 e **Pular** ficava abaixo da dobra. A 360 × 600, as ações ficam presas ao pé do diálogo enquanto o conteúdo rola. O foco pelo teclado em **Pular** aparece com o anel do DS.
2. **Página do curso.** Depois de enviar, o botão vira **Editar avaliação**.
3. **Conclusão.** Concluídas as aulas 2 e 3, a visita seguinte abre "Como foi o curso?" com as 4 estrelas e o comentário preenchidos.
4. **Ranking.** As regras mostram aula concluída +8, certificado emitido +15, **Avaliar uma aula** +2, **Avaliar um encontro** +3 e **Avaliar um curso** +10.
5. **Painel.** Como admin, **Avaliações** mostra a avaliação da aluna entre as de exemplo.

Sem erro de página nem de console, e sem rolagem horizontal em nenhuma captura.

### Limitações que seguem

- O fim real de vídeo do Bunny e do YouTube e o convite do encontro pela porta do link pedido continuam fora do navegador.
- Os cinco testes Python de concorrência dos outros módulos exigem o ambiente oficial e não rodaram.
- A demo não suspende contas pela tela; o painel sem aluno suspenso foi provado na demo por teste, com a suspensão gravada no estado da sessão.

