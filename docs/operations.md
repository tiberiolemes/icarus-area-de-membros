# Instalação e operação do Icarus

O Icarus é uma plataforma de área de membros e cursos online em React/Vite e Supabase, com licença MIT. Cada instalação atende uma organização. Os comandos de desenvolvimento usam o projeto Docker `icarus-courses-local` e as portas `58521` (API), `58522` (Postgres), `58524` (Mailpit) e `8088` (Vite). A instalação hospedada exige domínio, TLS, SMTP, configuração e credenciais próprias.

## Atualizar de versão

Cada versão nova sai como Release no GitHub, com as notas no [CHANGELOG](../CHANGELOG.md). A atualização aplica só as migrations novas sobre o histórico existente, publica as Edge Functions da mesma tag e gera o frontend de novo. Faça backup e ensaie numa cópia antes. Numa instalação hospedada, siga [Aplicar migrações no Supabase hospedado](#aplicar-migrações-no-supabase-hospedado). Para Linux com Docker, use o [roteiro da v0.1.6](#atualizar-uma-instalação-docker-completa) ou o [roteiro a partir da v0.2.0](#atualizar-o-stack-docker-a-partir-da-v020).

| Versão instalada | Histórico esperado | Migrations a aplicar |
| --- | --- | --- |
| 2.19.0 | Até `202611300003` | Nenhuma |
| 2.18.0 | Até `202611300002` | `202611300003` |
| 2.17.0 | Até `202611290008` | `202611300001` a `202611300003` |
| 2.16.0 | Até `202611290006` | `202611290007`, `202611290008` e `202611300001` a `202611300003` |
| 2.15.0 | Até `202611290005` | `202611290006` a `202611290008` e `202611300001` a `202611300003` |
| 2.14.1 | Até `202611290005` | `202611290006` a `202611290008` e `202611300001` a `202611300003` |
| 2.14.0 | Até `202611290005` | `202611290006` a `202611290008` e `202611300001` a `202611300003` |
| 2.13.0 | Até `202611280007` | `202611290001` a `202611290008` e `202611300001` a `202611300003` |
| 2.12.0 | Até `202611270001` | `202611280001` a `202611280007`, `202611290001` a `202611290008` e `202611300001` a `202611300003` |
| 2.11.0 | Até `202611260018` | `202611270001`, `202611280001` a `202611280007`, `202611290001` a `202611290008` e `202611300001` a `202611300003` |
| 2.10.1 | Até `202611260017` | `202611260018`, `202611270001`, `202611280001` a `202611280007`, `202611290001` a `202611290008` e `202611300001` a `202611300003` |
| 2.10.0 | Até `202611260016` | `202611260017`, `202611260018`, `202611270001`, `202611280001` a `202611280007`, `202611290001` a `202611290008` e `202611300001` a `202611300003` |
| 2.9.0 | Até `202611260013` | `202611260014` a `202611260018`, `202611270001`, `202611280001` a `202611280007`, `202611290001` a `202611290008` e `202611300001` a `202611300003` |
| 2.8.0 | Até `202611260012` | `202611260013` |
| 2.7.0 | `202611230001` a `202611250009` | `202611260001` e `202611260010` a `202611260012` |
| 2.5.1 | `202611230001` a `202611250005` | `202611250006` a `202611250008` |
| 2.5.0 | `202611230001` a `202611250004` | `202611250005` a `202611250008` |
| 2.4.0 | `202611230001` a `202611250003` | `202611250004` a `202611250008` |
| 2.3.0 | `202611230001` a `202611250002` | `202611250003` a `202611250008` |
| 2.2.2 ou 2.2.3 | `202611230001` a `202611250001` | `202611250002` a `202611250008` |
| 2.2.1 | `202611230001` a `202611230040` | `202611250001` a `202611250008` |
| 0.2.0 | `202611230001` a `202611230038` | `202611230039`, `202611230040` e `202611250001` a `202611250008` |
| 0.1.6 | `202611230001` a `202611230020` | `202611230021` a `202611230040` e `202611250001` a `202611250008` |

A `202611250004` cria os módulos da plataforma com todos ligados; depois da atualização, nada muda até um admin desligar um módulo em Configurações → Módulos. A `202611250005` cria três RPCs de leitura e registro do painel (denúncias e pedidos LGPD) e reserva a identidade de quem denunciou para administradores, inclusive na listagem genérica. A migration não cria tabelas nem altera dados. A `202611250006` adiciona as RPCs do painel e permite arquivar episódios, preservando os registros existentes. A `202611250007` ajusta as permissões da fila de comentários, registra as exportações CSV feitas pela tela de Membros ou Pedidos e pagina os eventos de auditoria antes de montar os rótulos quando a busca está vazia. A `202611250008` registra somente se a busca foi preenchida e limita a 10 exportações por minuto por administrador, somando as duas telas. O painel gera o arquivo após a confirmação do registro na auditoria.

Na atualização da 2.19.1 para a 2.20.0, publique só o frontend. Nenhuma migration nem Edge Function muda.

Na atualização da 2.19.0 para a 2.19.1, publique só o frontend. Nenhuma migration nem Edge Function muda.

Na atualização da 2.18.0 para a 2.19.0, aplique a migration `202611300003`, publique as Edge Functions `upload`, `shelf` e `portal` desta revisão e então publique o frontend. A ordem importa. Sem a migration, a `shelf` nova atualiza o GitHub e responde 200, sem prévia, porque a rodada da prévia falha sozinha, e o log da função registra essa falha a cada visita. A `shelf` passa a copiar para o bucket `icarus-brand`, na mesma rodada das estrelas, a imagem de compartilhamento dos sites fora do GitHub (veja [Edge Functions e secrets](#edge-functions-e-secrets)), e a `portal` passa a mostrar essa cópia no HTML de `/prateleira`. A `upload` muda só a resposta do limite por minuto, que passa a 429 `RATE_LIMITED` com "Muitas tentativas. Aguarde um minuto e tente novamente." no lugar do 422 genérico. Essa mudança está no `_shared/client.ts`, que as outras funções também usam, mas nelas o comportamento não muda, porque o limite já chegava como 429 (`checkout`, `capabilities`, `reauthenticate` e `media`) ou não passa por esse caminho; elas não precisam ser republicadas. O mesmo arquivo passa a entregar o `Deno.resolveDns` às funções, e só a `shelf` o usa. O `_shared/files.ts` ganha a leitura de GIF e a contagem dos quadros dele, que só a `shelf` usa. A `202611300003` acrescenta a `public.shelf_items` as colunas `preview_path`, que só aceita o caminho `shelf/...` gerado pela Edge, e `preview_checked_at`, vazias. Ela cria a tabela `app_private.shelf_preview_trash`, com RLS e sem acesso de nenhum papel, para os arquivos que nenhum item usa mais, e o gatilho `shelf_item_preview` (função `app_private.shelf_item_preview`), que tira a prévia quando o link muda e leva o caminho que sai da linha, por troca ou exclusão, para essa lixeira. Ela passa o limite do bucket `icarus-brand` de 500 KB para 1 MB e acrescenta `image/gif` aos tipos, porque a cópia chega com até 1 MB e pode ser GIF; o que o painel envia continua limitado a 500 KB pela `upload`. Se o bucket não estiver na configuração esperada (público, 500 KB, PNG, WebP, SVG e JPEG), ela para com "O bucket icarus-brand está com outra configuração. Confira o bucket antes de habilitar a prévia da Prateleira." e nada muda. Ela recria `app_private.shelf_json`, que acrescenta `preview_path` ao item fora do GitHub e faz `github_due` (o nome fica, porque o frontend publicado depende dele) cobrir também a prévia vencida e a lixeira por apagar. Ela também cria as duas RPCs que só a Edge `shelf` chama com a credencial de serviço, `app_shelf_preview_claim` (com o limite `shelf_preview`, de 30 rodadas por minuto na instalação, até 5 sites e 50 arquivos da lixeira por rodada e a varredura que leva à lixeira o arquivo `shelf/` com mais de 1 dia que nenhum item usa) e `app_shelf_preview_save`, que só grava no item cujo link ainda é o reservado. `app_shelf`, `app_portal_shelf` e `app_admin_shelf` mantêm a assinatura e só ganham `preview_path` no item, então a área do aluno e o painel da 2.18.0 seguem funcionando até o frontend novo, e os dados existentes não mudam. A CSP, o bloco de [Portal público no servidor web](#portal-público-no-servidor-web) e os secrets não mudam. Nada muda na Prateleira até a Edge `shelf` consultar um item publicado fora do GitHub, o que acontece na primeira visita à página com o módulo ligado; até lá, os cartões desses itens continuam sem imagem.

Na atualização da 2.17.0 para a 2.18.0, aplique as migrations `202611300001` e `202611300002`, publique as Edge Functions `upload`, `portal` e `shelf` desta revisão e então publique o frontend. A ordem importa. Sem as migrations, o frontend novo abre a tela de acesso no **Clássico** e a Prateleira do painel não carrega. Sem a `upload` nova, **Salvar** na aba **Tela de acesso** é recusado. A `shelf` é nova e entra com `verify_jwt = false`, como no `config.toml`, e o `GITHUB_TOKEN` dela é opcional (veja [Edge Functions e secrets](#edge-functions-e-secrets)). A `portal` passa a servir `/prateleira` e a imagem de compartilhamento dela e a pôr o endereço no `sitemap.xml`. O `_shared/client.ts` só passou a devolver o resultado do limite de tentativas, sem mudar o comportamento das funções que já o usavam (`checkout`, `reauthenticate` e `media`), que não precisam ser republicadas; as outras funções também não. A `202611300001` acrescenta à `app_private.installation_brand` as nove colunas da tela de acesso (`access_layout`, `access_flipped`, `access_title`, `access_description`, `access_text_color`, `access_background`, `access_background_path`, `access_logo_path` e `access_logo_ratio`) e as restrições `installation_brand_access_image_check` e `installation_brand_access_logo_check`. O padrão é a **Tela dividida**, e a instalação que já tem algum perfil em `public.profiles` passa ao **Clássico**, a tela de antes, até um admin salvar. Ela também acrescenta `image/jpeg` aos tipos do bucket `icarus-brand`, porque o fundo otimizado chega em JPEG no Safari. Se o bucket não estiver na configuração esperada (público, 500 KB, PNG, WebP e SVG), ela para com "O bucket icarus-brand está com outra configuração. Confira o bucket antes de habilitar JPEG." e nada muda. Ela cria `app_access_screen_commit`, que só a Edge `upload` chama com a credencial de serviço, `app_private.access_screen_json` e `app_private.access_screen_initial_layout`, que faz a escolha entre **Tela dividida** e **Clássico**, e recria `app_brand_asset_begin` (a logo e o fundo da tela de acesso, com o prefixo `access/`), `app_public_context` (acrescenta `access_screen`) e `app_admin_audit` (rótulo **Tela de acesso**). A `202611300002` acrescenta `shelf` à restrição `installation_modules_key_check`, com a linha `shelf` desligada, e à `app_private.installation_brand` o nome da Prateleira (`Prateleira`) e a frase (vazia). Ela cria as tabelas `shelf_categories` (com o índice único `shelf_categories_name_key`) e `shelf_items` (com a coluna gerada `github_repo`), vazias, com RLS e sem acesso direto. Cria também `app_shelf`, do membro, e `app_portal_shelf`, do visitante, executável por `anon` como as quatro do portal; as sete RPCs do painel, `app_admin_shelf`, `app_admin_save_shelf`, `app_admin_save_shelf_category`, `app_admin_delete_shelf_category`, `app_admin_save_shelf_item`, `app_admin_delete_shelf_item` e `app_admin_reorder_shelf`; as duas que só a Edge `shelf` chama com a credencial de serviço, `app_shelf_github_claim` (com o limite `shelf_github`, de 30 rodadas por minuto na instalação) e `app_shelf_github_save`; e o auxiliar privado `app_private.shelf_json`. Ela recria `app_public_context` (acrescenta `shelf_name`, nulo com o módulo desligado), `app_bootstrap` (acrescenta `shelf_name` a `settings`), `app_portal_sitemap` (acrescenta `shelf`) e `app_admin_audit` (rótulos da Prateleira). As funções recriadas nas duas migrations mantêm a assinatura, então a área do aluno e o painel da 2.17.0 seguem funcionando até o frontend novo, e os dados existentes não mudam além da escolha do **Clássico**. Quem já usa o bloco de [Portal público no servidor web](#portal-público-no-servidor-web) acrescenta `/prateleira` e `/prateleira/` ao `@portal_html` e passa o `/sitemap.xml` do `@portal_files` para o matcher próprio `@portal_sitemap`, que fixa `application/xml`, porque o Supabase hospedado entrega o XML como `text/plain`. Publique a `portal` antes. Acrescente `https://opengraph.githubassets.com` ao `img-src` da CSP (veja [Cabeçalhos do frontend hospedado](#cabeçalhos-do-frontend-hospedado)); sem ele, os cartões da Prateleira aparecem sem imagem. Membros e visitantes não veem nada da Prateleira até um admin ligar o módulo em Configurações → Módulos, e o painel já a mostra em **Conteúdo** para o admin preparar os itens antes.

Na atualização da 2.16.0 para a 2.17.0, aplique as migrations `202611290007` e `202611290008`, publique as Edge Functions `media` e `portal` desta revisão e então publique o frontend. A ordem importa. Sem as migrations, o painel novo não salva curso (a marcação nova é recusada com "Campos não permitidos."), a cor da marca nem o interruptor do portal. A `portal` é nova e entra com `verify_jwt = false`, como no `config.toml`. A `media` passa a aceitar a prévia sem conta (`kind=preview`), e os outros tipos continuam exigindo sessão. A `checkout` só passou a importar de `_shared/http.ts` o cálculo da chave do limite por IP, agora comum com a `media`, sem mudar o comportamento, e não precisa ser republicada; as outras funções também não. A `202611290007` acrescenta a `app_private.installation_brand` a cor da marca (`#000000`), o interruptor do portal (desligado), o título do topo (`Cursos`) e a frase do topo (vazia), e a `public.courses` a marcação `portal_hidden` (desmarcada). Ela cria `app_admin_save_brand_color` e `app_admin_save_portal` e recria `app_public_context`, `app_bootstrap`, `app_admin_save` e `app_admin_audit` com a mesma assinatura; salvar um curso pelo painel da 2.16.0 mantém a marcação gravada. A `202611290008` cria as quatro RPCs do visitante, executáveis por `anon` (`app_portal_catalog`, `app_portal_course`, `app_portal_lesson` e `app_portal_sitemap`), as três que só a Edge chama com a credencial de serviço (`app_portal_cover`, `app_portal_media` e `app_portal_media_throttle`) e os auxiliares privados, e recria `app_course_testimonials`, `app_private.course_rating` e `app_private.unlock_plans` para atender também o visitante, sem mudar o que o membro e a equipe veem. Nenhuma tabela é criada, e os dados existentes não mudam. Com o portal desligado, o padrão, as RPCs do visitante e a mídia de prévia recusam com "Portal indisponível." e a Edge `portal` devolve o `index.html` publicado sem alteração, então visitantes e membros não veem diferença até um admin ligar o **Portal público** em Configurações. Quando um admin for ligar o portal, acrescente antes o bloco de [Portal público no servidor web](#portal-público-no-servidor-web), com a Edge `portal` já publicada, para o Google e as redes sociais lerem as páginas. Antes disso o bloco não é necessário, porque com o portal desligado ele só põe a Edge na frente de todo acesso a `/`, inclusive dos membros. Sem ele, o portal ligado funciona no navegador, mas as capas dos cursos dão lugar ao nome do curso, os links compartilhados saem sem imagem e o `sitemap.xml` não abre. As imagens de compartilhamento ficam no bucket `icarus-brand`, com o prefixo `share/`.

Na atualização da 2.15.0 para a 2.16.0, aplique a migration `202611290006` e então publique o frontend. A ordem importa. O frontend novo pede `app_public_context` com `p_plan` em todo `/checkout?plano=`, e sem a migration todo checkout com plano escolhido falha. Nenhuma Edge Function muda: o checkout da Edge já reserva qualquer plano ativo pelo id, e a recusa do plano inativo continua no `app_checkout_begin`. A migration cria `plans.listed`, ligado em todos os planos existentes, então nenhuma lista muda até um admin desmarcar **Mostrar na lista de planos**. `app_public_context` ganha o parâmetro opcional `p_plan` e é recriada com os mesmos grants e o mesmo comentário `anon-ok`; chamada sem parâmetro, como faz o frontend da 2.15.0, devolve o mesmo de antes. `app_bootstrap`, `app_admin_commercial`, `app_admin_save` e `app_course` mantêm a assinatura, então a área do aluno e o painel da 2.15.0 seguem funcionando até o frontend novo, só sem os botões **Comprar** e sem o interruptor.

Na atualização da 2.14.x para a 2.15.0, publique só o frontend. Nenhuma migration nem Edge Function muda.

Na atualização da 2.14.0 para a 2.14.1, publique só o frontend. Nenhuma migration nem Edge Function muda.

Na atualização da 2.13.0 para a 2.14.0, aplique as migrations `202611290001` a `202611290005` e então publique o frontend. Nenhuma Edge Function muda nesta versão. A `202611290001` cria as tabelas `ratings` e `live_event_joins`, vazias, e passa a registrar o primeiro pedido do link da sala de cada encontro, sem mudar a abertura do link. A `202611290002` acrescenta ao ranking os pontos de avaliar uma aula (2), um encontro (3) e um curso (10) e faz a exclusão definitiva da aula apagar também os pontos das avaliações dela, que o resumo da exclusão passa a contar. A `202611290003` cria a tabela `rating_prompt_dismissals` e os convites de avaliação e acrescenta as dispensas ao export do titular. A `202611290004` cria o painel de avaliações e a marcação de depoimento, que fica na auditoria. A `202611290005` calcula a média pública dos cursos e os depoimentos da página do curso. As funções recriadas mantêm a assinatura, então a área do aluno e o painel da 2.13.0 seguem funcionando até o frontend novo, só sem as avaliações. Nada aparece no catálogo até um curso ter 5 avaliações de alunos. Depois da atualização, os alunos que já passaram de 30% das aulas ou concluíram cursos existentes recebem os convites desses cursos, um por visita, até avaliar ou pular cada um. Encontros que terminaram antes da atualização só convidam quem confirmou presença, porque o pedido do link começa a ser registrado na `202611290001`.

Na atualização da 2.12.0 para a 2.13.0, aplique as migrations `202611280001` a `202611280007`, publique as Edge Functions `upload`, `capabilities` e `media` desta revisão e então publique o frontend. A `202611280001` cria a tabela `material_lessons`, copia o vínculo atual de cada material com a aula e remove a coluna `materials.lesson_id`. O painel da 2.12.0 não mostra nem grava o vínculo depois dela, então publique o frontend em seguida. A `202611280002` cria a exclusão definitiva e tira a senha de arquivar e restaurar; o painel da 2.12.0 deixa de conseguir arquivar, porque a função antiga com senha sai. A `202611280003` recusa envio de vídeo também no banco. A `202611280004` cria o limite da busca no Bunny. A `202611280005` acrescenta a preferência de avanço automático do aluno, desligada para todos. A `202611280006` acrescenta a marcação de parcelamento sem juros nos planos, desmarcada para todos. A `202611280007` prepara a consulta ao Gravatar, que acontece na próxima entrada de cada pessoa sem foto. A Edge `upload` ganha as ações `delete` e `gravatar` e passa a recusar vídeo, a `capabilities` ganha a busca `bunny-videos` e a `media` pede `enablejsapi=1` ao player do YouTube, para a aula saber quando o vídeo terminou. Antes de publicar, acrescente à política de privacidade da instalação o envio do hash do email ao Gravatar (veja Gravatar e LGPD em [Instalação hospedada e recursos comerciais](#instalação-hospedada-e-recursos-comerciais)). Os vídeos e arquivos já enviados não mudam.

Na atualização da 2.11.0 para a 2.12.0, aplique a migration `202611270001_upload_limits.sql`, publique a Edge `upload` desta revisão, acrescente `'wasm-unsafe-eval'` ao `script-src` da CSP (veja Cabeçalhos do frontend hospedado) e então publique o frontend. A migration passa a recusar imagem acima de 500 KB e PDF acima de 5 MB em qualquer envio reservado pelo servidor; o print do feedback segue com 5 MB por outra função. Os arquivos já enviados não mudam.

Na atualização da 2.10.1 para a 2.11.0, aplique a migration `202611260018_lesson_youtube.sql`, publique a Edge `media` desta revisão e então publique o frontend. A migration aceita no campo de vídeo da aula o ID do Bunny ou o do YouTube e recusa outros valores; antes de aplicar, confira que nenhuma aula tem valor fora desses formatos (`select count(*) from public.lessons where video_id is not null and not (video_id ~ '^[0-9a-fA-F-]{36}$' or video_id ~ '^[A-Za-z0-9_-]{11}$')`). A Edge `media` da 2.10.1 não reconhece o YouTube, então publique a Edge antes de usar vídeos de lá.

Na atualização da 2.10.0 para a 2.10.1, aplique a migration `202611260017_certificate_defaults_volatile.sql`. Ela só tira a marcação de leitura da função que carrega o modelo de certificado, que quebrava a aba Certificado de Configurações. Não há Edge Function nem frontend novos.

Na atualização da 2.9.0 para a 2.10.0, aplique as migrations `202611260014_course_cover_focus.sql`, `202611260015_default_sections.sql` e `202611260016_certificate_defaults.sql`, publique as Edge Functions `upload` e `media` desta revisão e então publique o frontend. A `202611260014` acrescenta o foco do corte da capa, com o centro como padrão, e não altera as capas existentes. A Edge `media` da 2.9.0 continua funcionando durante a troca, só não entrega o foco. A Edge `upload` nova passa a recusar capa de curso acima de 500 KB. A `202611260015` torna as seções opcionais. Ela só cria a seção automática de um módulo quando alguém adiciona uma aula direto nele, então os cursos existentes não mudam.

Na atualização da 2.8.0 para a 2.9.0, aplique a migration `202611260013_installation_brand_svg.sql`, publique a Edge `upload` desta revisão e então publique o frontend. A migration mantém os caminhos das imagens existentes e aceita o RPC da Edge 2.8.0 durante a troca. As proporções legadas são lidas da própria imagem até o próximo envio.

Na atualização da 2.7.0, a `202611260001` habilita o Vault para as integrações e marca os pedidos existentes como Sandbox. A `202611260010` trata retenção, limites e assinatura de certificados. A `202611260011` habilita a edição do vídeo e a reordenação no painel. A `202611260012` limita os testes de conexão das integrações. Aplique as quatro, publique as funções `capabilities`, `checkout`, `asaas-webhook`, `media` e `reauthenticate` da mesma versão e só então publique o frontend. As variáveis existentes têm prioridade. O interruptor de cobranças em Produção começa desligado.

A retenção elimina contadores de mais de dois dias, nonces expirados e sessões encerradas. Quando o projeto já tem `pg_cron`, o serviço executa a limpeza diariamente. Nas demais instalações, a renovação de sessão por atividade amostra lotes curtos e usa um lock que desiste se outra sessão estiver limpando. O histórico em `audit_events` é mantido.

Publique também as Edge Functions da tag:
- na 2.4.0, `upload` passou a receber a logo, o ícone e a assinatura do certificado (`kind=brand-asset`) e a gravá-los no bucket público `icarus-brand`, criado pela `202611250003`;
- na 2.2.2, `checkout` e `reauthenticate` passaram a limitar tentativas, a `checkout` confere o Turnstile e todas exigem `APP_ORIGIN` em produção;
- na 2.2.1, `upload` passou a recusar foto de perfil fora de JPG ou PNG de até 500 KB, e `reauthenticate` confere a senha com a chave de serviço.

Antes de publicar, confira se `APP_ORIGIN` e `ICARUS_MODE` estão nos secrets das Edge Functions. Se o frontend já usa `VITE_TURNSTILE_SITE_KEY`, o desafio aparece no checkout da 2.2.2, mas só vale depois que `TURNSTILE_SECRET_KEY` estiver nos secrets. Grave esse segredo por último (veja [Edge Functions e secrets](#edge-functions-e-secrets)). Revisões não lançadas do `main` que usavam tabelas com prefixo `ica_` não seguem este caminho.

Admins veem no painel o aviso "Versão X disponível" quando sai uma Release maior que a instalada. Para isso, o navegador do admin consulta `https://api.github.com/repos/<dono>/<repositório>/releases/latest` no máximo uma vez a cada 24 horas, guardando a resposta no `localStorage`. A consulta não leva dados de membros, cursos ou configuração. Como em qualquer chamada do navegador a outro site, o GitHub recebe o IP, o navegador e o domínio do painel (cabeçalhos `Origin` e `Referer`). Uma resposta de erro do GitHub, como a do limite de requisições, também fica guardada por 24 horas, para o painel não repetir a consulta a cada recarga. Sem rede, com a consulta bloqueada ou interrompida, nada chega ao GitHub e o painel tenta de novo na próxima abertura. O repositório padrão é o oficial, `tiberiolemes/icarus-area-de-membros`. Para acompanhar outro, gere o build com `VITE_ICARUS_UPDATE_REPO=dono/repositório`; com a variável vazia, o aviso fica desligado e nada é consultado. O Icarus não publica uma Content Security Policy própria. Se o seu servidor definir uma, inclua `https://api.github.com` em `connect-src`. Com a consulta bloqueada, sem rede ou no limite de requisições do GitHub, o aviso só não aparece.

## Requisitos do Docker dedicado

Execute o instalador em uma máquina ou VM Linux de teste reservada. Use Docker Engine estável da série **29.x**, a partir da **29.10.0**, e a distribuição oficial completa do Supabase CLI **2.109.1** no PATH. O Docker 28.0 corrigiu o alcance de portas de loopback no segmento L2 e o 28.3.3 corrigiu a exposição após recarga do firewalld (CVE-2025-54388). A série 28 está fora da manutenção upstream. O preflight confere o Linux, a versão estável e a identidade do daemon. [Publicação de portas](https://docs.docker.com/engine/network/port-publishing/) · [Correção no Docker 28.3.3](https://docs.docker.com/engine/release-notes/28/#2833) · [Ramos mantidos pelo Moby](https://github.com/moby/moby/blob/master/project/BRANCHES-AND-TAGS.md#docker-engine-branches) · [Docker 29.10.0](https://docs.docker.com/engine/release-notes/29/#29100).

Use um daemon próprio, com armazenamento próprio e acesso exclusivo. No provisionamento, confirme que o firewall do Docker está ativo, a bridge IPv4 usa NAT, o daemon deixa o roteamento direto desativado e a VM dispensa encaminhamento externo dessas portas. O instalador cria a bridge IPv4 com NAT e loopback e verifica os mapeamentos efetivos. Para cada ensaio novo, parta de um checkout limpo e de um daemon sem containers, inclusive parados, volumes ou redes próprias. Imagens em cache são permitidas. Use ambientes separados para o stack completo e o QA DB-only. [Bridge, NAT e filtragem no Docker](https://docs.docker.com/engine/network/packet-filtering-firewalls/).

Use o binário principal `supabase` do pacote oficial. Configure `supabase-go` somente como componente do pacote, conforme a distribuição. O instalador desativa o envio de telemetria do CLI via ambiente. O start usa o CLI e o upgrade do QA usa o `psql` do Postgres verificado. [Distribuição do CLI](https://github.com/supabase/cli/releases/tag/v2.109.1).

Exponha o daemon reservado por um socket Unix real chamado `icarus-install.sock`, em um diretório real do usuário com permissão `0700`. Confirme o nome do daemon, a origem do socket e seu diretório de dados durante o provisionamento da VM. O instalador compara o ID declarado com o ID lido no daemon e usa o mesmo socket para Docker, Supabase e testes. Um contexto, um alias de socket ou a ausência de containers em execução são insuficientes para comprovar a reserva.

```sh
export ICARUS_INSTALL_DOCKER_HOST=unix:///caminho/privado/icarus-install.sock
unset DOCKER_CONTEXT DOCKER_TLS_VERIFY DOCKER_CERT_PATH DOCKER_API_VERSION
export DOCKER_HOST="$ICARUS_INSTALL_DOCKER_HOST"
export ICARUS_INSTALL_DOCKER_ID="$(docker --host "$DOCKER_HOST" info --format '{{.ID}}')"
```

Consulte o inventário desse daemon antes do ensaio com `docker container ls -a`, `docker volume ls` e `docker network ls --filter type=custom`. Confirme as portas TCP livres na VM. Para o stack completo, use API em 58521, Postgres em 58522 e `[local_smtp]` ativo em 58524. Portas SMTP/POP3 adicionais, TLS da API e pooler ficam desativados nesse perfil. O instalador confere o TOML e sonda as portas antes de criar recursos e repete o inventário antes do start. O CLI pode parar e limpar recursos pelo label do projeto se o start falhar. Preserve a exclusividade do daemon e das portas até o instalador terminar. [Implementação do Supabase CLI 2.109.1](https://github.com/supabase/cli/blob/v2.109.1/apps/cli-go/internal/utils/docker.go#L96-L145).

### Recuperar um lock interrompido

O erro informa o caminho `icarus-install.sock.lock` e o PID quando disponível. Leia `owner.json` no diretório indicado. Compare PID, comando e horário com o processo da VM. Preserve o lock enquanto o dono, um subprocesso do CLI/Docker ou uma operação do ensaio puder estar ativo. Para upgrade, use o daemon dedicado e o ID do registro de QA para consultar `pg_stat_activity` e confirmar que nenhuma sessão `icarus-qa-upgrade` permanece. Se a interrupção ocorreu antes de gravar o dono, confirme que a VM está exclusiva e que todos os processos do ensaio terminaram.

Somente após essas confirmações, remova o `owner.json` desse lock, se presente, e use `rmdir` no diretório exato. Confira o histórico e os logs da tentativa antes de repetir. Preserve as instalações, os recibos e o restante de `.local`.

## Instalação nova

1. Extrair o archive da tag pretendida ou clonar o checkout correspondente. Na raiz com `package-lock.json`, instalar Node.js 24+, npm e executar `npm ci`. Para testes, instalar também Deno 2 e Python 3. A demonstração opcional usa `ffmpeg` com `libx264`.
2. Rodar `node scripts/local.mjs start` com a declaração do Docker dedicado. O CLI nativo cria o banco e aplica as migrations com histórico real. A bridge nasce com publicação padrão em loopback. O script confere a rede, os IDs e os bindings efetivos antes de acessar o stack e só declara pronto após Auth, Storage, RPC pública e Edge responderem. Nas próximas partidas e paradas, opera apenas os IDs registrados. Em falha antes de registrar os IDs, preserve os diagnósticos e provisione outro ambiente vazio para um novo ensaio.
3. Executar `npm run test:db`. O runner usa `psql` e Python 3 para os SQLs de asserção/rollback e a corrida da outbox. A saída detalhada fica privada em `.local/test-db/`. A execução imprime somente status e contagens. As corridas especializadas de comunidade, certificado e lançamentos têm destinos e fixtures de QA próprios.
4. Rodar `npm run dev` e abrir explicitamente `http://127.0.0.1:8088`. Essa é a origem CORS padrão. Outro hostname exige configurar `APP_ORIGIN` **exato** no servidor; não derivar do header Host nem usar `*`.

### Atualizar uma instalação Docker completa

Use este roteiro para o stack completo da v0.1.6 criado pelo Supabase CLI, com API em `58521`, Postgres em `58522` e Mailpit em `58524`. O instalador da versão nova exige um daemon vazio na primeira partida. Neste roteiro, o stack existente continua sob o controle dos comandos da versão instalada, com os mesmos volumes e dados. A atualização usa a tag nova como fonte das migrations, Edge Functions e frontend.

1. Em uma janela de manutenção, suspenda frontend, webhooks e jobs que escrevam no stack. Mantenha Postgres e Storage acessíveis para o backup. No daemon de origem, registre os IDs completos dos containers Postgres e Storage e confirme os volumes nos mounts. Na raiz da tag v0.1.6, com os mesmos contexto e socket Docker da instalação, execute:

   ```sh
   node scripts/local.mjs status
   node scripts/backup.mjs dump
   node scripts/backup.mjs verify-restore
   ```

   Guarde `.local/backups/` e a configuração privada em armazenamento restrito. O dump inclui o histórico nativo quando presente. Com a máquina parada, tire um snapshot dos discos que contêm os dados do daemon, os volumes e a configuração. Preserve esse snapshot fora dos volumes atualizados e restaure-o em uma VM isolada para o ensaio, com a mesma versão do Supabase e com SMTP externo, webhooks e jobs desativados. Na cópia, suba o stack pelos comandos da v0.1.6 e confira DB, Storage, histórico e acesso a objetos privados antes de proceder. Se a verificação falhar, preserve a instalação e investigue.

2. Extraia a tag nova em outro diretório. Em um shell sem contexto remoto e executado na mesma máquina do daemon, aponte `ICARUS_ANTIGO` e `ICARUS_NOVO` para os diretórios absolutos das duas versões. Confirme que `docker port "$ICARUS_DB_ID" 5432/tcp`, com o ID completo registrado do Postgres, mostra `127.0.0.1:58522` e que o TOML da tag nova declara `icarus-courses-local` e essa porta. Com o CLI `2.109.1`, use o perfil local criado pelo `status` da v0.1.6:

   ```sh
   icarus_cli_local() {
     SUPABASE_SERVICES_HOSTNAME=127.0.0.1 supabase \
       --workdir "$ICARUS_NOVO" --profile "$ICARUS_ANTIGO/.local/supabase-profile.toml" "$@"
   }
   icarus_cli_local migration list --local
   icarus_cli_local db push --local --dry-run
   ```

   Para uma v0.1.6 íntegra, o banco deve registrar `202611230001` a `202611230020` e a prévia deve listar somente as migrations a partir da `202611230021` até a última da tag nova. Se houver lacuna, versão extra ou SQL aplicado manualmente sem registro, pare e compare o schema e os recibos com a fonte em uma cópia. `migration repair` altera somente o histórico. Use esse comando apenas em uma reconciliação explícita com prova do DDL já efetivo. Evite reset do banco, reexecução de seed e limpeza de volumes.

3. Depois do ensaio e da conferência do destino, execute a aplicação e confira que as duas colunas do histórico coincidem, cada versão aparece uma vez e o novo dry-run está vazio:

   ```sh
   icarus_cli_local db push --local
   icarus_cli_local migration list --local
   icarus_cli_local db push --local --dry-run
   ```

   Se a aplicação falhar, preserve o erro e confira o schema e o histórico antes de repetir. Uma falha ao registrar a versão pode ocorrer após o `COMMIT` do arquivo SQL. Restaure em uma cópia ou reconcilie com evidência da versão exata. Retome a origem preservada ou restaure o snapshot e o conjunto de banco, Storage e configuração para voltar à versão anterior.

4. Reinicie somente Edge Functions pelo helper da v0.1.6, apontando a fonte para a tag nova. A cópia da configuração abaixo contém a URL local e a chave pública. O runtime Edge continua usando o ambiente privado da instalação existente.

   ```sh
   cd "$ICARUS_ANTIGO"
   ICARUS_FUNCTIONS_WORKDIR="$ICARUS_NOVO" node scripts/local.mjs functions-restart
   install -m 600 .env.local "$ICARUS_NOVO/.env.local"
   cd "$ICARUS_NOVO"
   npm ci
   npm run dev
   ```

   Confirme a saúde de Auth, Storage, PostgREST e Edge, além dos IDs e volumes já registrados. Valide login de conta existente, acesso a material privado, permissões de membro e admin e um convite via Mailpit antes de liberar escritas. Execute a mesma sequência na instalação de origem só depois de validar a cópia. O ensaio DB-only abaixo usa projeto próprio e serve à verificação do instalador.

### Atualizar o stack Docker a partir da v0.2.0

Ensaie primeiro numa cópia desligada da internet pública, sem webhooks, SMTP externo ou tarefas de pagamento. Separe os checkouts das duas tags em `ICARUS_ANTIGO` e `ICARUS_NOVO`. Use o socket e o ID do daemon que instalou o stack. Suspenda escritas da aplicação e dos jobs. Faça e verifique o backup pelos comandos da versão instalada, incluindo Postgres e Storage, e preserve o ambiente Edge e um snapshot da VM para recuperação.

1. No checkout antigo, rode `node scripts/local.mjs status` com `ICARUS_INSTALL_DOCKER_HOST` e `ICARUS_INSTALL_DOCKER_ID`. Confira os IDs registrados em `.local/local-installation.json`. O CLI deve usar o mesmo `DOCKER_HOST` e `SUPABASE_SERVICES_HOSTNAME=127.0.0.1`. Na tag nova, rode `supabase migration list --local` e `supabase db push --local --dry-run`. Compare a sequência remota com a da tag instalada. Depois do ensaio e da conferência, rode `supabase db push --local`. Confira novamente a lista e a prévia vazia.
2. Confira por `docker inspect --format '{{json .Mounts}}' "$ICARUS_EDGE_ID"` que o Edge registrado monta `supabase/functions` do checkout antigo, com o ID completo conferido no recibo. Enquanto o frontend está suspenso, pare só esse Edge pelo ID. Preserve a pasta de funções antiga e instale a pasta completa da nova tag no mesmo caminho da montagem, incluindo `_shared`. Copie somente o `.env` privado da pasta antiga com modo `0600`. Se o caminho da montagem for outro, use a origem exibida no `inspect`, dentro do checkout registrado. Preserve o TOML, o checkout, a rede, o ambiente do contêiner e os volumes do stack original.
3. No checkout antigo, rode `node scripts/local.mjs functions-restart`. O helper retoma o mesmo Edge e valida as respostas. Confira `capabilities`, login de uma conta existente, mídia privada assinada, acesso de membro e admin e um convite via Mailpit. A configuração precisa dos secrets da versão nova para exercer integrações elegíveis. Em produção, configure secrets pelo procedimento da instalação antes de ativar funcionalidades externas.
4. Copie com modo `0600` o `.env.local` do checkout antigo para o novo. No checkout novo, use `umask 022`, `npm ci`, `npm run build` e sirva o novo `dist` depois dos testes. Confira o frontend com a mesma URL pública do ambiente Edge. Em falha, restaure o snapshot e o conjunto de banco, arquivos e configuração e volte à versão antiga do frontend e das funções.

### Ensaio de banco isolado

`node scripts/clean-install.mjs install` (ou sem argumento) cria o projeto DB-only `icarus-courses-install-qa` em uma bridge própria com `127.0.0.1:58622`. O diretório `.local/clean-install` precisa estar ausente. Use o gate do Docker dedicado, inventário vazio e porta livre acima. Um start interrompido pode deixar o diretório ou a rede da tentativa. Preserve o diagnóstico e use um ambiente vazio para repetir.

- `node scripts/clean-install.mjs verify` exige o Postgres registrado em execução, o mesmo daemon e a mesma rede, somente o binding esperado, arquivos idênticos à fonte e histórico completo. Roda a suíte SQL com fixtures sintéticas no ID do Postgres.
- `node scripts/clean-install.mjs upgrade` exige o mesmo destino em execução, configuração original, histórico consecutivo e arquivos já copiados idênticos à fonte. Pelo ID registrado, o `psql` executa cada migration e registra sua versão em `supabase_migrations.schema_migrations` na mesma transação. Os arquivos fonte permanecem íntegros e delimitados por `BEGIN` e `COMMIT`. Só versões inteiras podem formar o prefixo aplicado. Para retomar, confira o histórico e `.local/command-failure.json`. Se uma tentativa com a versão anterior do instalador deixou schema e histórico divergentes, preserve o QA para diagnóstico e use uma cópia íntegra para o novo ensaio. `.local/clean-install-evidence.json` registra a última ação concluída. [Transações em PL/pgSQL](https://www.postgresql.org/docs/17/plpgsql-transactions.html).
- Rode `node --test scripts/clean-install.test.mjs scripts/local.test.mjs` para validar as recusas, o encaminhamento do upgrade e os fluxos do instalador com dublês. Para aceite nativo, use o archive do commit pretendido, aplique todas as migrations da árvore e confirme histórico e SQL/outbox no QA. Para ensaiar a transição 028 → 029 em outro daemon vazio, use o mesmo instalador com as migrations e os testes SQL da revisão anterior à 029. Após instalar e verificar o histórico até 028, recoloque as migrations e testes do archive-alvo no mesmo checkout, preserve `.local` e execute `upgrade` seguido de `verify`.
- Para o aceite completo de terceiros, use também um stack Supabase novo com Auth, PostgREST, Storage, Edge Functions e Mailpit. Exercite primeiro administrador, cadastro/convite, MFA, autorização, mídia privada e os fluxos abaixo. Um build sem `.env.local` comprova compilação. `npm run local:start` e `node scripts/test-integrations.mjs --local` verificam o stack configurado com as fixtures da demonstração.

### Migrations e fluxos da árvore atual

Aplique todas as migrations do repositório em ordem até `202611300003` antes de servir este frontend. A `026` prepara as notificações usadas pela `029`, e a `025` reaproveita validação da `024`. Preserve o bucket privado `icarus-private`, o bucket público de marca `icarus-brand`, as policies RLS e os `GRANT`/`REVOKE` da fonte. A aplicação autentica pelas autoridades do Supabase e os papéis continuam separados dos direitos por plano.

| Migration | O que configurar ou validar |
| --- | --- |
| `021` | Editar o texto de uma publicação com imagem privada, confirmar que a imagem anterior permanece e que a edição volta à moderação. |
| `022` | Em `/admin/podcasts`, cadastrar e publicar episódio com ID YouTube e link opcional de episódio Spotify. Em `/app/podcasts`, validar busca, capítulos e marcação de assistido. |
| `023` | Agenda e acervo em `/app/encontros-ao-vivo` e edição em `/admin/encontros`. O operador fornece data, duração, permissão por plano, link Zoom/Meet e gravação opcional. O backend autoriza acesso e confirmação de presença. |
| `024` | Com uma aula publicada, validar favoritos, notas restritas ao titular e comentários que passam pela moderação. |
| `025` | Configurar as seções editoriais no admin da aula e testar capítulos com mídia, checklist por membro e, se usado, CTA com link HTTPS oficial do WhatsApp. |
| `026` | Validar central, preferências, leitura e avisos de certificado/comentário aprovado com dois membros. Os avisos são internos ao aplicativo. |
| `027` | Buscar cursos, módulos e aulas publicados com membros de planos diferentes e validar o acesso de cada resultado. |
| `028` | Concluir aula/emitir certificado no mesmo cenário de atualização de perfil e suspensão. Conferir resultado consistente, erro recuperável em disputa e ausência de escrita parcial. |
| `029` | Configurar anúncio de curso ou módulo em rascunho, inscrever membro elegível e publicar. Conferir o aviso interno por inscrição e os gates de acesso na entrega. |
| `030` | Em duas contas, marcar episódios distintos e baixar os dados de cada titular em Configurações. Conferir apenas seus próprios IDs em `podcast_watches`, inclusive depois de um episódio voltar a rascunho. |
| `031` | Enviar um feedback com print pelo cabeçalho da área de membros. Confirmar leitura apenas pelo titular ou por admin com sessão válida, transição auditada na fila e export do titular. Atualizar as Edge Functions de upload e mídia da mesma revisão. |
| `032` | Acessar Dashboard e Analytics como admin e conferir períodos, valores agregados, funil e contagem de conclusões por aula. Conferir a negativa a outros papéis. |
| `033` | Validar Ranking com ações de dois membros, deduplicação e expurgo de fixtures por titular. Conferir a projeção mínima e a trilha no export. Fechamento mensal e prêmios seguem em definição. |
| `034` | Salvar o nome pelo editor de Marca e conferir a atualização nas molduras pública e autenticada. Repetir em duas sessões para validar a revisão, o conflito e o evento de auditoria. |
| `035` | Acessar Dashboard, Analytics e Feedbacks com admin sem autenticador. Ativar o segundo fator em Sua conta → Segurança, confirmar a recusa de uma sessão AAL1 e acessar novamente após validar o código. |
| `036` | Confirmar que somente a sessão autenticada executa a edição de publicações e que o backend preserva as regras de autoria e moderação. |
| `037` | Abrir duas aulas de mesmo slug em seções diferentes pelo currículo e pela busca. Conferir notificações, progresso e endereços anteriores. |
| `038` | Verificar o retorno do checkout visitante no mesmo navegador, o prazo do recibo e a consulta da conta titular após expirar. |
| `039` | Conferir no Dashboard e no Ranking o intervalo personalizado, incluindo eventos na data final em Brasília. |
| `040` | Abrir a vitrine com aluno novo e com aluno em andamento. Iniciar e retomar uma aula pelo cartão e conferir o acesso para cursos e módulos restritos. |
| `202611250001` | Comprar como visitante, trocando o email e a `attempt_key` a cada tentativa, e conferir que a sexta tentativa no mesmo minuto, do mesmo IP, recebe 429. Repetir o mesmo email e conferir o 429 na quarta. Errar a senha da reautenticação seis vezes no minuto e conferir a liberação no minuto seguinte. Publicar a `checkout` e a `reauthenticate` da mesma tag. |
| `202611250002` | Entrar com o código marcando Lembrar por 15 dias, ficar parado além de 2 h (membro) ou 30 min (equipe) e conferir que o acesso continua. Sem a caixa, conferir que a sessão expira como antes. Conferir que Sair encerra a sessão e que uma sessão só com senha continua recusada quando há fator verificado. |
| `202611260013` | Enviar os três SVGs da marca, verificar recorte, proporção, temas, favicon e certificados. Conferir a recusa de SVG malformado e gravação direta do navegador no Storage. |
| `202611260014` | Enviar uma capa de curso de até 500 KB e conferir a recusa de uma maior. No editor do curso, mudar o foco do corte pelo clique e pelos controles, salvar e conferir a capa na lista de cursos, na página do curso e no início de uma aula com vídeo guardado na plataforma, se houver. Conferir que instrutor salva o foco e que moderador e membro não conseguem. |
| `202611260015` | Em Estrutura e aulas, clicar em Adicionar aula direto num módulo sem seções e conferir que a aula aparece sem cabeçalho de seção no painel, na ementa e no currículo da aula. Num módulo com seções, conferir que a aula solta vem antes delas e que Reordenar continua funcionando. Conferir que um curso existente não muda. |
| `202611260016` | Em Configurações → Certificado, salvar responsável e cargo e enviar a assinatura em PNG. Num curso em Usar o modelo global, conferir o modelo em leitura e emitir um certificado com ele; trocar o modelo e conferir que o certificado já emitido não muda. Personalizar um curso e conferir que ele usa os próprios dados. Conferir que cursos com responsável preenchido antes da atualização continuam personalizados. |
| `202611260017` | Abrir Configurações → Certificado como admin e conferir que o modelo carrega sem erro. |
| `202611260018` | Colar um link do YouTube numa aula, salvar, reabrir e conferir o link. Abrir a aula como aluno e ver o vídeo tocar. Conferir a recusa de um link do Vimeo. |
| `202611270001` | Enviar uma foto de capa de alguns MB e um PDF de material, conferir a mensagem com a redução e, no Storage, o objeto menor (a capa em `.webp`). Abrir a capa e baixar o PDF. Conferir a recusa de imagem acima de 500 KB e de PDF acima de 5 MB na tela e por chamada direta à Edge. |
| `202611280001` | Em Materiais, vincular um material a duas aulas pelas caixas de seleção, salvar, reabrir e conferir as duas. Abrir o material como aluno com acesso a só uma das aulas e conferir o acesso; sem acesso a nenhuma, conferir a recusa. Conferir que os vínculos de antes da atualização continuam. |
| `202611280002` | Abrir a Zona de perigo de uma aula com progresso e comentários, conferir o resumo, excluir e conferir que a aula, o progresso e os comentários saíram, que o arquivo saiu do Storage e que um certificado já emitido continua em `/verificar`. Arquivar e restaurar um registro sem senha. Conferir que moderador e membro não conseguem excluir. Publicar a `upload` da mesma tag. |
| `202611280003` | Tentar enviar um MP4 como material e como anexo do suporte e conferir a recusa com "A plataforma não recebe vídeo. Use o Bunny Stream ou o YouTube." Abrir uma aula antiga com vídeo guardado na plataforma, se houver, e conferir que ele toca. |
| `202611280004` | Com o Bunny configurado, abrir uma aula no painel, usar **Buscar no Bunny**, escolher um vídeo e conferir o ID e a duração preenchidos. Conferir que moderador e membro recebem 403 na ação `bunny-videos`. Publicar a `capabilities` da mesma tag. |
| `202611280005` | Ligar **Avançar para a próxima aula automaticamente** numa aula, marcar como concluída e conferir a ida à próxima. Deixar terminar um vídeo do Bunny e um do YouTube e conferir a contagem. Conferir que a opção continua ligada em outro aparelho. Publicar a `media` da mesma tag. |
| `202611280006` | Marcar **Parcelamento sem juros no cartão** num plano e conferir "sem juros" na aba Assinatura do aluno. Desmarcar e conferir "em até 12x" com o aviso do valor final. |
| `202611280007` | Entrar com uma conta sem foto que tenha Gravatar e conferir a foto no topo e no perfil. Com uma conta sem Gravatar, conferir a imagem padrão. Enviar uma foto e conferir que ela substitui a do Gravatar. |
| `202611290001` | Concluir uma aula como aluno, dar 4 estrelas com comentário em **Avalie esta aula** e conferir que o formulário dá lugar a "Sua avaliação foi enviada.". Conferir que a equipe não vê o bloco e que a aula não concluída não mostra as estrelas. Pedir o link da sala de um encontro e baixar os dados do titular em Configurações, conferindo `ratings` e `live_event_joins`. |
| `202611290002` | Avaliar uma aula, um curso e um encontro e conferir no Ranking +2, +10 e +3 pontos e as regras **Avaliar uma aula**, **Avaliar um encontro** e **Avaliar um curso**. Editar uma avaliação e conferir que os pontos não mudam. Excluir para sempre uma aula avaliada e conferir que os pontos da avaliação saem. |
| `202611290003` | Com um curso de 4 aulas, concluir 2 e conferir o convite "Como está sendo o curso?" na tela seguinte fora da aula; usar **Pular** e conferir que ele não volta. Avaliar pelo botão **Avaliar curso**, concluir as aulas obrigatórias e conferir o convite "Como foi o curso?" preenchido. Num encontro terminado há menos de 7 dias, com presença confirmada, conferir "Como foi o encontro?". |
| `202611290004` | Em Avaliações, como admin e como instrutor, filtrar por tipo, curso e período e conferir média, total e distribuição. Como admin, ligar **Mostrar como depoimento** num comentário de curso e conferir o registro na auditoria. Editar o comentário como aluno e conferir que o depoimento sai do ar. |
| `202611290005` | Com 5 avaliações de alunos num curso, conferir as estrelas com "4,6 · 5 avaliações" no catálogo e na página do curso; com 4, conferir que a média não aparece. Conferir na página do curso o depoimento marcado com o primeiro nome e a inicial do sobrenome. |
| `202611290006` | Num curso com a regra **Planos selecionados**, conferir como aluno sem acesso o cartão do plano com **Comprar este curso** e a ida a `/checkout?plano=`. Desmarcar **Mostrar na lista de planos** num plano e conferir o selo **Fora da lista**, a ausência dele na aba **Assinatura** e no checkout sem plano e a venda pelo link. Conferir que um plano inativo não aparece em lugar nenhum. |
| `202611290007` | Em Configurações → Plataforma e marca, escolher uma amostra em **Cor da marca** e salvar; conferir a recusa de `#ffff00` pelo contraste e de `#12` pelo formato. Em **Portal público**, ligar o interruptor e salvar o título e a frase do topo. No editor de um curso, marcar **Esconder do portal público**, salvar, reabrir e conferir a marcação. Conferir que membro e instrutor não gravam a cor nem o portal. |
| `202611290008` | Com o portal ligado, abrir `/`, a página de um curso e uma aula de prévia sem conta; conferir o cadeado das aulas fechadas e a volta à aula depois de entrar. Conferir que o curso escondido, o rascunho e o conteúdo da aula que não é prévia não aparecem, o `sitemap.xml` e o `robots.txt`. Desligar o portal e conferir "Portal indisponível." nas RPCs do visitante. Publicar a `media` e a `portal` da mesma tag. |
| `202611300001` | Em Configurações → Tela de acesso, escolher cada layout, inverter a disposição, preencher título e descrição, trocar o plano de fundo (inclusive por uma imagem de 1920 × 1080) e enviar uma logo exclusiva. Salvar e conferir `/entrar` nos dois temas, a 360 px e no computador. Conferir que a instalação que já tinha usuários abriu no Clássico, que um título de 101 caracteres é recusado sem mudar nada e que membro e instrutor recebem 403 na Edge `upload`. Publicar a `upload` da mesma tag. |
| `202611300002` | Em Conteúdo → Prateleira, mudar o nome, criar duas categorias e três itens (um deles repositório do GitHub e outro em rascunho), reordenar e salvar. Ligar o módulo em Configurações → Módulos e conferir `/app/prateleira` com a busca, os filtros e as três ações. Com o portal ligado, conferir `/prateleira` sem conta, Cursos e o nome no topo do portal e o endereço no `sitemap.xml`. Depois de uma visita, recarregar e conferir as estrelas e a data do repositório. Conferir que membro não grava e que, com o módulo desligado, nada aparece para membros e visitantes. Publicar a `portal` e a `shelf` da mesma tag. |
| `202611300003` | Com o módulo ligado, cadastrar em Conteúdo → Prateleira um item publicado com o link de um site que tenha imagem de compartilhamento. Abrir `/app/prateleira`, recarregar depois da visita e conferir a imagem no cartão e o arquivo `shelf/` no bucket `icarus-brand`; com o portal ligado, conferir a imagem em `/prateleira` sem conta. Trocar o link e conferir que a imagem sai na hora; excluir o item e conferir que o arquivo sai do bucket depois de uma nova visita. Conferir que o item do GitHub continua com a imagem do GitHub e que membro, instrutor e `anon` não executam `app_shelf_preview_claim` nem `app_shelf_preview_save`. Publicar a `shelf` e a `portal` da mesma tag. |
| `202611250003` | Em Configurações → Plataforma e marca, enviar a logo colorida e a branca em PNG ou WebP de até 500 KB e o ícone em PNG quadrado; trocar e remover cada um. Conferir a logo nas telas de entrada antes do login, no menu do aluno e do admin, no checkout e no certificado, nos dois temas, e o ícone na aba. Na aba Certificado de um curso, enviar a assinatura em PNG, emitir um certificado e conferir a assinatura e o "Emitido por" com o nome da instalação na tela, em `/verificar` e no PNG e PDF. Conferir que um arquivo renomeado, maior que 500 KB ou fora das dimensões é recusado e que um membro recebe 403. Publicar a `upload` da mesma tag. |

**Logo, ícone e assinatura** ficam no bucket público `icarus-brand`, com limite de 500 KB por arquivo, conferido pela Edge `upload`. Desde a 2.19.0, o bucket aceita até 1 MB e GIF, para a prévia dos sites da Prateleira (prefixo `shelf/`), que só a Edge `shelf` grava. Em Configurações → Plataforma e marca, logos aceitam SVG, PNG e WebP. O favicon aceita SVG e PNG quadrado. A assinatura do curso continua em PNG e o certificado preserva a assinatura da emissão. O arquivo anterior de marca sai do Storage após a gravação do novo caminho. Cópias em cache podem ficar acessíveis por até um ano, então envie somente imagens que possam ser públicas.

Para SVG, a prévia e o envio passam pela mesma Edge. Ela confere o papel de admin, a sessão com segundo fator quando aplicável e o limite de tentativas. O navegador nunca grava diretamente no bucket de marca. A limpeza preserva formas, traçados, grupos, títulos, gradientes, máscaras, recortes e referências internas de desenho. Remova estilos definidos em bloco, imagens e fontes externas no editor. Converta textos em curvas. O Icarus remove esses itens e recusa XML inválido, DTD, entidades declaradas, referências cíclicas e documentos complexos demais. O SVG suporta até 32 camadas de composição, contadas a cada aplicação de máscara, recorte, SVG aninhado ou opacidade do elemento abaixo de 100%, inclusive nas expansões de `use`. O servidor reduz a resolução da medição de margens para desenhos mais pesados. A imagem gravada continua vetorial e o ícone SVG ganha um contorno quadrado transparente.

Confira a prévia dos dois temas antes de salvar. Verifique a logo na entrada, nos menus, no topo, no painel, na verificação pública e nos arquivos PNG e PDF do certificado. No ambiente hospedado, confira `Content-Type: image/svg+xml` no objeto e CORS para exportar o certificado. A aplicação carrega a arte por `<img>`. O upload do Storage não configura CSP por objeto. Se controlar o proxy de Storage, aplique `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` nas respostas do bucket como defesa adicional. Na CSP do frontend, a origem pública de Storage fica em `img-src` e `connect-src`. A prévia desenha o SVG limpo numa imagem de origem opaca e mostra apenas o PNG do canvas. Para isso, mantenha `data:` e `blob:` em `img-src`.

**Exclusão definitiva.** Desde a 2.13.0, a Zona de perigo dos editores de aula, seção, módulo, material e pasta apaga o item e o que depende dele, sem senha. Podem excluir admin e instrutor, até 20 exclusões por minuto. Antes de confirmar, a janela mostra o que será apagado. O banco apaga primeiro e a Edge `upload` remove depois os arquivos do bucket `icarus-private`. Se o Storage falhar, a exclusão vale mesmo assim, a tela avisa e o log da função registra a quantidade de arquivos, sem os caminhos. Ficam os certificados emitidos e o registro de auditoria da exclusão, com o nome do item. O painel não desfaz a exclusão, então mantenha o [backup](#backup-completo-mínimo-da-aplicação) em dia. Arquivar e restaurar também deixam de pedir senha. Continuam a confirmação na tela, o papel conferido no servidor, o limite de 30 por minuto e a auditoria.

**Lembrar por 15 dias** vale para todos os papéis, inclusive admin e equipe, e a caixa vem desmarcada. Oriente a equipe e os alunos a não marcá-la em computador compartilhado ou público: até o fim dos 15 dias, quem abrir aquele navegador entra sem senha nem código. Para encerrar antes, use Sair, que encerra a sessão da conta em todos os aparelhos. O limite é conferido no banco pela `202611250002`, e nenhuma configuração do Supabase Auth precisa mudar.

A validação de navegação também cobre entrada e confirmação de email, primeira senha, perguntas de onboarding, edição parcial do perfil e MFA opcional. A seed fornece perguntas iniciais editáveis. Cadastre os próprios cursos, aulas, materiais, planos, ofertas e documentos legais pelo fluxo administrativo apropriado.

## Primeiro administrador sem conteúdo demo

Em instalação real, use um administrador próprio. As migrations e a seed padrão deixam usuários, preços, cursos e ofertas comerciais a cargo do operador. O helper abaixo exige o stack local registrado. Ele consulta as credenciais do Auth na instalação validada e usa o ID registrado do Postgres para promover a conta. Para Supabase hospedado, siga o [procedimento do primeiro administrador hospedado](#primeiro-administrador-hospedado).

```sh
node scripts/first-admin.mjs invite email-do-responsavel
```

O operador informa o destino deliberadamente. O script usa Auth Admin nativo para criar conta **não confirmada**, com markers exclusivos de app_metadata e `password_setup_required=true`; nenhuma senha é fornecida, conhecida, impressa ou enviada. O Auth pode gerar internamente uma credencial aleatória. O convite nativo vai para o SMTP configurado, que no ambiente entregue é Mailpit local. SDK200 não comprova recebimento externo.

O titular abre o convite recebido, confirma email, define sua própria senha pela Edge `password-setup`, conclui onboarding. Pode ativar MFA TOTP nas configurações de segurança quando desejar. O operador então executa:

```sh
node scripts/first-admin.mjs promote
```

Essa ação é SQL privilegiado **específico para o ID salvo em `.local/first-admin.json`**, sem RPC pública de papel. Só promove se a conta não for demo/suspensa, tiver email confirmado, primeira senha concluída. Demais usuários não conseguem editar role pelo perfil. Contas com fator verificado exigem JWT/sessãoAAL2; contas sem fator podem operar em AAL1; não existe bypass por email ou marker no user_metadata. O arquivo privado do operador não deve ser commitado.

## Cabeçalhos do frontend hospedado

Envie os cabeçalhos pelo servidor que entrega o `index.html` e o fallback da aplicação. Em Caddy, coloque o bloco abaixo dentro do site HTTPS e substitua `https://projeto.supabase.co` pela origem de `VITE_SUPABASE_URL`. Use também a origem pública do Storage se ela for diferente. A mesma política se aplica ao login e à administração.

```caddyfile
header {
    Content-Security-Policy "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self' https://projeto.supabase.co https://api.github.com https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com https://player.mediadelivery.net https://iframe.mediadelivery.net https://www.youtube-nocookie.com https://open.spotify.com; img-src 'self' data: blob: https://projeto.supabase.co https://i.ytimg.com https://opengraph.githubassets.com; media-src 'self' blob: https://projeto.supabase.co; form-action 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'"
    Strict-Transport-Security "max-age=31536000"
    X-Content-Type-Options "nosniff"
    Referrer-Policy "strict-origin-when-cross-origin"
    Permissions-Policy "camera=(), microphone=(), geolocation=()"
    X-Frame-Options "DENY"
}
```

`style-src 'unsafe-inline'` permite os estilos aplicados pelos componentes React, como a posição do vídeo. `'wasm-unsafe-eval'` libera só a compilação de WebAssembly, sem liberar `eval` de JavaScript. O qpdf, carregado do próprio site quando alguém envia um PDF, usa esse recurso para comprimir o arquivo sem perda antes do envio. Sem ele, o PDF sobe sem otimizar, dentro do limite de 5 MB. O JavaScript usa apenas arquivos próprios e o Turnstile. A consulta de atualizações usa `api.github.com`. A imagem dos itens da Prateleira vem de `opengraph.githubassets.com`; sem esse domínio na CSP, os cartões aparecem sem imagem. Site com domínio próprio para o player deve acrescentar a origem exata à lista de frames. Aplique HSTS no HTTPS depois de verificar o certificado e o redirecionamento HTTP. Use `caddy validate` antes de recarregar a configuração. Confira os cabeçalhos no login e em uma rota interna e teste os frames de Turnstile, Bunny, YouTube e Spotify, a marca do Storage, a ajuda e o checkout em uma instalação de ensaio. Consulte a [referência do Caddy](https://caddyserver.com/docs/caddyfile/directives/header) e as [diretrizes do Turnstile](https://developers.cloudflare.com/turnstile/reference/content-security-policy/).

## Portal público no servidor web

Com o **Portal público** ligado, o catálogo (`/`), as páginas de curso e de aula de prévia (`/cursos/...`), a Prateleira (`/prateleira`, com o módulo ligado), o `sitemap.xml`, o `robots.txt` e os arquivos em `/portal-arquivos/` vêm da Edge `portal`. Ela devolve o `index.html` publicado com título, descrição, endereço canônico, Open Graph, dados estruturados e o conteúdo visível já no HTML, para o Google e as prévias de link do WhatsApp, LinkedIn e Facebook. Com o portal desligado, ela devolve o mesmo `index.html` sem alteração (com `noindex,nofollow`) e 404 nos arquivos, mas continua na frente de todo acesso a `/`, inclusive dos membros, sem ganho. Por isso, acrescente o trecho abaixo só quando for ligar o portal.

Em Caddy, use o bloco abaixo e substitua `dominio.com.br`, `/srv/icarus/dist` e `https://projeto.supabase.co` pelos valores da instalação. O fallback da aplicação precisa ficar no seu próprio `handle`, depois dos três do portal, senão o `try_files` reescreve `/cursos/...` e `/prateleira` para `/index.html` antes de o pedido chegar à Edge. Publique a Edge `portal`, com `verify_jwt = false` como no `config.toml`, antes de acrescentar o bloco. O fallback só cobre respostas 5xx, e um 404 ou 401 em JSON do gateway seria entregue como a página. Se o Caddy nem chegar à Edge (DNS, TLS ou conexão recusada), o `handle_errors` entrega o mesmo `index.html` em `/`, `/cursos/...` e `/prateleira`, com o status 502 do próprio Caddy, e a aplicação abre normalmente; o `sitemap.xml`, o `robots.txt` e os arquivos continuam com o 502 sem corpo.

```caddyfile
dominio.com.br {
    root * /srv/icarus/dist
    header {
        # cabeçalhos da seção anterior
    }
    @portal_html path / /cursos/* /prateleira /prateleira/
    @portal_sitemap path /sitemap.xml
    @portal_files path /robots.txt /portal-arquivos/*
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
    handle @portal_sitemap {
        reverse_proxy https://projeto.supabase.co {
            rewrite /functions/v1/portal{uri}
            header_up Host {upstream_hostport}
            header_down Content-Type "application/xml; charset=utf-8"
            header_down -Content-Security-Policy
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
    handle_errors {
        handle @portal_html {
            rewrite * /index.html
            file_server
        }
    }
}
```

O Supabase hospedado entrega o HTML das Edge Functions como texto puro no domínio dele, por isso o Caddy fixa o `Content-Type` das páginas e remove a CSP da resposta, para valer só a do site. O XML do `sitemap.xml` também chega como `text/plain`, por isso ele tem o matcher próprio `@portal_sitemap`, que fixa `application/xml`. Numa instalação Docker, a origem do `reverse_proxy` é a da API local.

- A Edge lê o `index.html` em `APP_ORIGIN/index.html` ou no endereço de `PORTAL_SHELL_URL`, com prazo de 5 segundos e sem seguir redirecionamento, e o revalida com `If-None-Match` a cada pedido. Se ele estiver fora do ar, redirecionado ou sem `<div id="root"></div>` e o `meta robots` com `noindex,nofollow` (deploy em andamento, servidor mal configurado), a Edge responde 503 e o `handle_response` entrega o `index.html` estático. O pedido do `index.html` leva o cabeçalho `X-Icarus-Portal-Shell: 1`, e a Edge que o recebe responde 503 na hora, então uma origem que aponte de volta para a própria Edge não entra em laço.
- As fontes da imagem de compartilhamento vêm de `/brand/Inter-Regular.ttf` e `/brand/Inter-SemiBold.ttf` na mesma origem do `index.html`.
- Imagens de compartilhamento e capas saem com `Cache-Control: public, max-age=31536000, immutable`, porque o endereço muda com o conteúdo. As páginas, o `sitemap.xml` e o `robots.txt` saem com `no-cache`.
- Ao desligar o portal, esconder ou despublicar um curso, a próxima resposta da Edge já é a página de hoje ou 404 com `noindex`, e a imagem e a capa deixam de ser servidas pela origem. Cópias em cache (navegador, CDN e prévias de link já geradas nas redes) e a imagem guardada no bucket `icarus-brand` podem continuar existindo até expirarem ou serem removidas.

Confira com `caddy validate` antes de recarregar. Depois, `curl -sI https://dominio.com.br/` deve trazer 200, `text/html; charset=utf-8` e uma só `Content-Security-Policy`; `curl -sI https://dominio.com.br/index.html`, 200 sem redirecionamento; `curl -s https://dominio.com.br/ | grep -c portal-static`, 1 com o portal ligado e 0 com ele desligado; `curl -s https://dominio.com.br/prateleira | grep -c portal-static`, 1 com o portal e a Prateleira ligados; e `curl -sI https://dominio.com.br/sitemap.xml | grep -i content-type`, `application/xml; charset=utf-8`.

## Edge Functions e secrets

`start` cria o Edge Runtime com o stack nativo. `functions` verifica sua prontidão e `functions-restart` recupera também o Edge registrado que já parou, desde que os demais serviços estejam ativos. O comando usa o ID e a configuração original. `stop` para os IDs registrados e preserva containers e volumes. O start aguarda até 30 s por Auth/Storage/PostgREST e até 90 s pela resposta Edge. Os recibos ficam em `.local/start-evidence.json` e `.local/edge-readiness.json`. `.local/command-failure.json` guarda o diagnóstico privado de falhas do CLI.

`local-bindings.mjs` valida bindings em uso pelo instalador. Os comandos antigos de reparo e rollback foram desativados. Journals e backups legados ficam disponíveis para inspeção explícita.

`.env.local` contém somente `VITE_SUPABASE_URL` e a anon key pública. `.local/service.env` contém credenciais de operação. Antes do primeiro `start`, configure `.local/edge.env` com permissão `0600`. O instalador copia esse arquivo para `supabase/functions/.env` com a mesma permissão para consumo pelo CLI. Alterações nas variáveis Edge exigem configurar um novo stack isolado. O CLI fornece os secrets reservados `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` ao runtime. Guarde service role, Asaas, Bunny e senhas no servidor.

Configuração Edge local mínima:

```dotenv
APP_ORIGIN=http://127.0.0.1:8088
ICARUS_MODE=local
ICARUS_PUBLIC_SUPABASE_URL=http://127.0.0.1:58521
```

Em runtime hospedado pode ser usado `SUPABASE_PUBLIC_URL=https://dominio-publico`. `PORTAL_SHELL_URL` é opcional e indica o endereço do `index.html` publicado que a Edge `portal` lê; sem ele, vale `APP_ORIGIN/index.html`. Use quando a Edge não alcança o domínio público. O alias `ICARUS_PUBLIC_SUPABASE_URL` evita o prefixo reservado pelo CLI local. O cliente server usa `SUPABASE_URL` interno; URLs assinadas devolvidas ao browser têm apenas a origem trocada para a pública configurada, somente quando a origem original é a API interna conhecida e o caminho é Storage privado assinado. Path/query permanecem íntegros. Origem inesperada falha fechada. Nunca imprimir o token/query de uma URL assinada.

Fora do modo local (`ICARUS_MODE=local`), `APP_ORIGIN` é obrigatório. Sem ele, em produção, com `ICARUS_MODE` ausente ou com valor diferente, as funções respondem 503 `CONFIGURATION_REQUIRED` em vez de usar `http://127.0.0.1:8088`, que só vale no modo local. Os convites pós-pagamento usam esse endereço. Como a resposta sai sem CORS, o navegador mostra só um erro de conexão; o código aparece no log da função ou numa chamada por `curl`.

**Checkout e reautenticação têm limite de tentativas** no banco.
- O checkout aceita 5 tentativas por IP, 5 por conta logada e 3 por email do comprador. O limite por email vale também para quem está logado, porque usa o email da conta. Trocar a `attempt_key` não contorna o limite.
- A reserva aceita até 60 novos pedidos por minuto por instalação, inclusive sem o cabeçalho de IP. Retomar uma tentativa existente preserva o ambiente original e não consome a cota global. Ao atingir o teto, o servidor responde 429 e a transação não cria o pedido.
- A confirmação de senha da `reauthenticate` aceita 5 tentativas por minuto e 20 por hora por usuário.
- Passou do limite, a Edge responde 429 `RATE_LIMITED` e a janela seguinte libera.
- O IP vem só de `cf-connecting-ip`, que a Cloudflare deve preencher no Supabase hospedado, e o IPv6 conta pelo bloco /64. Confira na instalação depois de publicar: do mesmo IP, trocando o email a cada tentativa, a sexta no minuto deve receber 429. Se só o limite por email agir, o cabeçalho não chega à função.
- O `x-forwarded-for` é ignorado: o primeiro valor é o que o cliente escreve, e o último pode ser o próprio proxy, o mesmo para todos.
- Sem `cf-connecting-ip`, valem os limites por email, conta, instalação e o Turnstile.
- Numa instalação própria sem a Cloudflare na frente, deixe um proxy que remova o `cf-connecting-ip` vindo do cliente e o preencha com o IP real. Sem isso, o cliente escolhe o IP do limite.
- O banco guarda um md5 com prefixo fixo do IP e do email, não o texto. Isso não é anonimização: um IPv4 se recupera testando os endereços, e um email conhecido se confirma pelo hash.
- O feed, os materiais, os podcasts e os encontros aceitam 60 consultas por minuto por usuário, com janela própria para cada recurso. O servidor aplica os limites antes de listar dados.
- A mídia da aula de prévia sem conta (`media` com `kind=preview`) aceita 30 pedidos por minuto por IP (`portal_media_ip`) e 600 por minuto na instalação (`portal_media`), antes de consultar a aula. O IP vem do mesmo `cf-connecting-ip`, com o IPv6 pelo bloco /64, e o banco guarda só a chave derivada. Passou do limite, a Edge responde 429 `RATE_LIMITED`. A URL do arquivo vale 120 segundos.
- Sem um `cf-connecting-ip` preenchido por um proxy confiável, o cliente escolhe a própria chave do limite por IP da prévia, trocando o cabeçalho a cada pedido, e só o teto de 600 por minuto da instalação continua valendo. Sem o cabeçalho, vale só esse teto. O teto é um só para todos os visitantes, então quem o esgota bloqueia as prévias de todos até o minuto seguinte. Use a Cloudflare ou o proxy descrito acima, como no checkout.

**Retenção operacional.** O banco remove em lotes os contadores com mais de dois dias, os nonces vencidos e as sessões Icarus vencidas há mais de um dia. Um marcador de sessão vencida fica associado ao ID do Auth até o Auth apagá-lo, para impedir que o acesso seja reaberto. A auditoria de ações é mantida. Quando `pg_cron` já está instalado na aplicação da migration, a rotina roda diariamente às 03h35 no fuso do cron do banco. Nos demais ambientes, o limitador inicia lotes curtos em uma amostra das consultas bem-sucedidas e evita rodadas simultâneas com um lock sem espera.

**Turnstile no checkout.** Com o segredo `TURNSTILE_SECRET_KEY` nos secrets das Edge Functions, a `checkout` confere o token em `https://challenges.cloudflare.com/turnstile/v0/siteverify` antes de reservar o pedido ou falar com o Asaas.
- Token ausente ou recusado volta como 403 `CAPTCHA_FAILED`.
- Se a Cloudflare não responde, volta 503 e a compra fica bloqueada.
- Gere o frontend com `VITE_TURNSTILE_SITE_KEY` do mesmo widget: com o segredo e sem a chave do site, toda compra é recusada.
- Se o script da Cloudflare não carrega no navegador, o checkout mostra o aviso para recarregar e não envia a compra, como no login.
- Em uma instalação com `ICARUS_MODE=production`, a falta de `TURNSTILE_SECRET_KEY` bloqueia o checkout com 503 `CAPTCHA_UNAVAILABLE`, inclusive para pedidos no Sandbox. Em modo local, o segredo é opcional.
- O segredo fica só no servidor e é gravado por último, depois de ver o token chegar na página publicada.

**Estrelas do GitHub na Prateleira.** `GITHUB_TOKEN` é opcional. Sem ele, a Edge `shelf` usa a API pública do GitHub (60 consultas por hora por IP, que no Supabase hospedado podem ser divididas com outros projetos). Um token de acesso pessoal de granularidade fina, sem nenhuma permissão, aumenta o limite. A Edge consulta no máximo 10 itens por visita à página, cada um no máximo uma vez por dia, e mantém o último dado quando o GitHub não responde ou responde com o limite de consultas (429, ou 403 com `x-ratelimit-remaining: 0`, com `retry-after` ou com uma mensagem de limite, qualquer uma que traga "rate limit"). O 403 sem esses sinais é repositório bloqueado pelo GitHub: as estrelas e a data dele ficam vazias e a próxima consulta fica para o dia seguinte, como no repositório apagado. Se o GitHub recusar o token (401), a Edge registra um aviso no log da função, sem o valor do token, e as estrelas param de atualizar até o secret ser trocado ou removido.

**Prévia dos sites na Prateleira.** Desde a 2.19.0, na mesma rodada, a Edge `shelf` copia para o bucket `icarus-brand`, com o prefixo `shelf/`, a imagem de compartilhamento (`og:image`, `og:image:secure_url` ou `twitter:image`) de até 5 itens fora do GitHub por visita, cada um no máximo uma vez por dia, e tenta de novo em 1 h quando o site não responde. As estrelas do GitHub e a prévia correm juntas e independentes: o limite ou a falha de uma não impede a outra, e a falha que não é o limite vai ao log da função, com o nome da rodada e o status. Ela não usa secret. Os pedidos saem da Edge para a internet, com 5 segundos de prazo, só para `https` na porta padrão e nunca para IP, `localhost`, `.local`, `.internal` ou nome que resolva para endereço interno; a imagem tem até 1 MB e 4096 px de cada lado, e GIF animado não entra. A CSP não muda, porque o navegador carrega a cópia pela origem do Storage, que já está em `img-src`. O arquivo de item excluído, de link trocado ou de imagem substituída sai do bucket na rodada seguinte, e o arquivo `shelf/` criado há mais de 1 dia que nenhum item usa (de rodada interrompida) também; se o bucket recusar, a Edge tenta de novo em 1 h e registra um aviso no log da função, com a mensagem do Storage, como faz quando não consegue gravar a prévia. Se o arquivo de um item sumir do bucket (apagado à mão no painel do Supabase), a consulta diária seguinte do item envia a imagem de novo. Antes de cada pedido, da página, da imagem e de cada redirecionamento, a Edge resolve o nome (A e AAAA, pelo `Deno.resolveDns`) e não pede nada se algum endereço for interno (privado, loopback, link-local, CGNAT, multicast, documentação e afins, também o IPv4 dentro de um IPv6), então um nome público como `127.0.0.1.nip.io` não leva à rede interna; um erro inesperado do resolvedor também vai ao log, uma vez por rodada, só com o nome do erro. O fetch resolve o nome de novo, e um DNS que troca a resposta entre as duas consultas (DNS rebinding) ainda passa; por isso, num servidor próprio, a Edge continua sem dever alcançar serviços internos sem autenticação. Se o runtime não tiver o `Deno.resolveDns`, ou negar a permissão de rede para ele, a Edge não pede nada aos sites: as prévias tentam de novo em 1 h e o log da função recebe, uma vez por rodada, "A Edge shelf não conferiu o DNS dos sites (Deno.resolveDns indisponível ou sem permissão de rede) e deixou as prévias para daqui a 1 h, sem pedir nada aos sites.". No `supabase/edge-runtime` v1.76.2, o da CLI local, o `Deno.resolveDns` responde; no Supabase hospedado, confira o log da função depois da primeira visita à Prateleira.

O config declara `verify_jwt=false` para os handlers que fazem autorização própria: capabilities/checkout guest/recibo/webhook precisam chegar sem JWT; media/upload/reauth/password-setup exigem Auth `getUser/getClaims` e gates de sessão/recurso; process-invites aceita exclusivamente a credencial de serviço. portal serve as páginas e os arquivos do portal público sem JWT. Ela chama as RPCs do visitante com a chave pública e só a capa e a imagem de compartilhamento usam a credencial de serviço. shelf atualiza as estrelas e a data do GitHub e, desde a 2.19.0, a prévia dos sites da Prateleira sem JWT e sem ler o corpo do pedido; o banco escolhe os itens e limita as rodadas, e só as quatro RPCs dela e o bucket `icarus-brand` usam a credencial de serviço. Desativar o gateway não torna a mídia pública. As provas HTTP positivas/negativas ficam no relatório de aceite.

## Configurar Asaas e Bunny Stream

Em **Administração → Configurações → Integrações**, o painel mostra o estado e a origem de cada campo. Para salvar credenciais, gerar o token do webhook ou alterar o interruptor de Produção, ative 2FA em **Sua conta → Segurança**, entre com o segundo fator e confirme sua senha na operação. O banco aceita até cinco alterações por minuto por administrador e registra as ações sem os valores. Campos de chave vazios mantêm o conteúdo salvo.

### Gateway Asaas

1. Comece em **Sandbox**. Selecione o ambiente, informe a chave de API correspondente e salve.
2. Clique em **Gerar token**. Copie o token da janela e a **URL do webhook** para o painel Asaas daquele ambiente. Use os eventos de checkout `CHECKOUT_PAID`, `CHECKOUT_CANCELED` e `CHECKOUT_EXPIRED`, e os eventos de estorno e contestação usados pela conciliação. A URL contém `?ambiente=sandbox` ou `?ambiente=production`. Ao rotacionar o token, atualize o painel Asaas imediatamente.
3. Use **Testar conexão** com o segundo fator confirmado. São até 10 testes por minuto por administrador, somando Asaas e Bunny Stream. O teste só consulta a API do ambiente escolhido. Faça o ensaio de Pix/cartão, webhook, confirmação e convite no Sandbox da instalação, com comprador fictício autorizado. Antes de liberar acesso por `CHECKOUT_PAID`, o Icarus consulta as cobranças do checkout na API e confere situação, forma e total.
4. Para configurar Produção, selecione **Produção** e repita os passos com a chave e o webhook desse ambiente. Antes de ativar **Cobranças em produção**, confirme o Turnstile do checkout e faça **Testar conexão** com a chave e o token atuais. A aprovação vale por 24 horas para ligar o interruptor. Confirme a senha para ativar ou desativar. Uma mudança nas credenciais de Produção invalida a aprovação e desliga as cobranças. A desativação impede novas cobranças e os webhooks autenticados continuam conciliando pedidos já registrados.

As variáveis `ASAAS_ENV`, `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN` continuam valendo para o ambiente ativo. Para manter webhooks de ambientes distintos após uma troca, configure cada conta com sua URL com `ambiente` explícito e guarde as credenciais correspondentes no cofre. A URL legada sem parâmetro usa o ambiente ativo ou Sandbox quando ele estiver ausente. Se houver token definido no servidor, a rotação é feita nesse ambiente. Pause e desative cobranças antes de trocar variáveis de Produção, depois rode um novo teste e reative pelo painel. `ASAAS_ITEM_IMAGE_BASE64` pode adicionar uma imagem do item no checkout.

**Juros do parcelamento.** O checkout aceita até 12 parcelas no cartão. Na aba **Assinatura** do aluno, cada plano mostra a parcela de 12 vezes (preço dividido por 12, arredondado para cima no centavo) e o valor à vista. Quem paga os juros do parcelamento é definido na conta do Asaas, não no Icarus. Marque **Parcelamento sem juros no cartão** no plano só quando a conta do Asaas não repassa esses juros ao aluno. Com a marcação, o cartão diz "sem juros". Sem ela, diz "em até 12x no cartão" e avisa que o valor final da parcela é confirmado no pagamento. A marcação muda só o texto mostrado, não a cobrança.

**Cache e rotação.** A consulta pública de disponibilidade guarda apenas os indicadores dos provedores. Cada instância da Edge mantém esses indicadores e, no caso do webhook, a leitura do Vault por até 60 segundos. Após rotacionar o token, a propagação às instâncias já ativas pode levar até um minuto. O checkout continua consultando as credenciais atuais antes de reservar uma cobrança.

**Monitoramento do limite global.** Acompanhe as respostas HTTP 429 da Edge `checkout` e o código `PT429` do RPC `app_checkout_begin` no PostgREST. A Edge apresenta esse código como `RATE_LIMITED`. Separe essas recusas das do RPC `app_checkout_throttle`, que aplica os limites por identidade. Use a contagem do bucket `checkout_global` por minuto, os picos legítimos de pedidos e as recusas para calibrar o teto inicial de 60 reservas novas por minuto. Registre apenas contagens e códigos, mantendo fora dos registros o corpo do checkout e os dados do comprador.

**Supabase compartilhado.** Em 26/nov/2026, Tibério aceitou o risco de a chave de Produção do Asaas no Vault ser legível por quem tem a `service_role` do projeto. Mantenha essa credencial do Supabase apenas em servidores dele, sem disponibilizá-la a sistemas de terceiros.

### Bunny Stream

Desde a 2.13.0, a plataforma não recebe vídeo. Cada aula usa um vídeo do Bunny Stream ou um link do YouTube. O que foi enviado antes continua valendo. A aula toca o vídeo guardado e o material em MP4 continua disponível para baixar. No editor da aula, **Buscar no Bunny** lista os vídeos da biblioteca pela API do Stream, com a chave guardada no servidor. A busca vale para admin e instrutor, com até 30 consultas por minuto por pessoa, e o botão só aparece com o Bunny configurado.

Salve o **ID da biblioteca**, a **Chave de API do Stream**, o **Hostname da CDN** sem protocolo ou caminho e a **Chave de autenticação do player**. Use **Testar conexão** para validar o ID e a chave de API. No Bunny, autorize o domínio do Icarus, ative a autenticação por token do player e restrinja o acesso direto a arquivos. Abra uma aula que use um vídeo dessa biblioteca para conferir a reprodução assinada. O teste de API não verifica a chave de assinatura, o hostname da CDN nem as regras de reprodução do provedor.

As variáveis correspondentes são `BUNNY_LIBRARY_ID`, `BUNNY_STREAM_API_KEY`, `BUNNY_CDN_HOST` e `BUNNY_TOKEN_KEY`. Em instalações que já usam `BUNNY_ALLOWED_DOMAIN`, a assinatura continua exigindo que o hostname de `APP_ORIGIN` seja igual a ele. Esse domínio é o do aplicativo. O hostname da CDN é o da biblioteca e o servidor sempre usa a URL oficial do iframe para reprodução.

O cofre usa os registros `icarus_integration_asaas` e `icarus_integration_bunny`. Mantenha o backup recuperável do Vault com o backup da instalação. O roteiro de backup de aplicação abaixo abrange os schemas de aplicação, Auth e Storage. Para recuperação das credenciais, valide a restauração do Vault do próprio Supabase ou reprovisione as credenciais e faça novo teste antes de religar cobranças.

## Instalação hospedada e recursos comerciais

- Provisione um projeto Supabase próprio e [aplique as migrations](#aplicar-migrações-no-supabase-hospedado). Configure `ICARUS_MODE=production`, o `APP_ORIGIN` exato, a URL pública HTTPS da API, a Site URL do Auth e a URL absoluta de `/auth/callback` na allowlist. Publique as Edge Functions de `supabase/functions/` com a política de JWT do `supabase/config.toml`. Homologue convite, recuperação e confirmação de email com o SMTP real. `EMAIL_CONFIGURED=true` apenas sinaliza a configuração no aplicativo.
- Gere `dist/` com a URL do seu projeto e sua chave pública em `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. Sirva por HTTPS com fallback das rotas para `index.html`. Se o CAPTCHA do Supabase Auth estiver ligado (Turnstile), gere o build também com `VITE_TURNSTILE_SITE_KEY`, a chave do site de um widget que inclua o hostname da instalação; o segredo fica só no Supabase Auth. Sem essa chave, entrar, cadastrar, recuperar senha e reenviar confirmação são recusados pelo Auth. Ao redistribuir, acompanhe a aplicação com o [texto MIT](../LICENSE) e preservação das licenças de terceiros indicadas em [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). Use nomes, marcas e conteúdos para os quais você tenha autorização.
- **Gravatar e LGPD.** Na primeira entrada de quem não tem foto, a função `upload` (ação `gravatar`) envia ao Gravatar, serviço da Automattic, o SHA-256 do email em minúsculas e sem espaços e consulta `https://gravatar.com/avatar/<hash>?s=160&d=404` por até 5 segundos. Foto JPG ou PNG de até 100 KB fica guardada no Storage como avatar, só se a pessoa ainda não tiver foto; a resposta 404 e o arquivo recusado (outro formato, acima de 100 KB ou assinatura inválida) marcam `profiles.gravatar_checked_at` para não repetir; resposta 5xx, erro de rede e tempo esgotado, inclusive no meio da leitura do arquivo, não marcam, e a consulta volta no próximo acesso. Quem vê o avatar nunca fala com o Gravatar. O hash do email é dado pessoal, então a política de privacidade da instalação precisa dizer que ele é enviado ao Gravatar para buscar a foto de perfil.
- Publique os textos legais aprovados e configure planos, preços e ofertas reais no admin antes de abrir cadastro ou compra. Configure o Asaas e o Bunny pelo [roteiro de integrações](#configurar-asaas-e-bunny-stream). Emissão fiscal, mídias externas e links de terceiros dependem da instalação de destino.
- Configure o [primeiro administrador](#primeiro-administrador-hospedado) em uma instalação vazia. Configure o consumidor de convites no servidor com credencial de serviço e valide entrega real em ambiente autorizado.

### Aplicar migrações no Supabase hospedado

Use a raiz da tag pretendida e o CLI `2.109.1`. Para atualizar a v0.1.6, primeiro pause escritas da aplicação e dos jobs e prepare a recuperação do projeto. Confirme um backup de banco atualizado e restaurável no Dashboard ou siga o roteiro de backup lógico do Supabase, incluindo `auth`, `storage` e o histórico `supabase_migrations`. Copie também os bytes dos objetos privados pelos meios de exportação do Storage e preserve as configurações de Auth, Edge e secrets em armazenamento restrito. O backup de banco contém os metadados do Storage. Ensaie a restauração do banco e dos objetos em um destino isolado antes do upgrade. [Backup e restauração do banco](https://supabase.com/docs/guides/platform/backups) · [Backup lógico pelo CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) · [Download de objetos do Storage](https://supabase.com/docs/guides/storage/management/download-objects)

No terminal do operador, confirme a referência do projeto no Dashboard e use-a em `SUPABASE_PROJECT_REF`. Forneça `SUPABASE_DB_PASSWORD` pelo ambiente protegido do operador para os comandos vinculados. Autentique o CLI, revise o histórico e confira a prévia antes de autorizar a aplicação.

```sh
supabase login
supabase link --project-ref "$SUPABASE_PROJECT_REF"
supabase migration list --linked
supabase db push --linked --dry-run
```

Em um projeto novo, o histórico do Icarus deve estar vazio e todas as migrations da tag devem aparecer no plano. Na v0.1.6, o histórico deve estar completo de `202611230001` até `202611230020` e o plano deve começar na `202611230021`. Na v0.2.0, o histórico vai até `202611230038` e o plano lista só `202611230039` e `202611230040`. Se o histórico divergir ou houver DDL aplicado manualmente, verifique o schema contra a tag original em uma cópia antes de prosseguir. `migration repair` só corrige metadados do histórico e exige prova da mudança já aplicada ou revertida. [Histórico de migrações](https://supabase.com/docs/reference/cli/supabase-migration-list) · [Aplicação e dry-run](https://supabase.com/docs/reference/cli/supabase-db-push)

Depois de validar o destino e o plano, aplique e confira o histórico e o dry-run final. O push padrão aplica as migrations pendentes. Para uma instalação vazia que queira as perguntas iniciais do formulário, use `supabase db push --linked --include-seed` no primeiro push. Preserve a seed original em instalações em uso. Se a aplicação falhar, preserve o diagnóstico e confira schema e histórico antes de tentar novamente, inclusive se o `COMMIT` da migration já ocorreu e seu registro falhou. Restaure e valide uma cópia do backup antes de qualquer retorno de versão.

```sh
supabase db push --linked
supabase migration list --linked
supabase db push --linked --dry-run
```

Com todas as versões registradas e sem pendências, publique as Edge Functions e o frontend da mesma tag. Valide login, convite, material privado e permissões de membro e admin antes de reabrir escritas.

### Primeiro administrador hospedado

Use uma instalação vazia de administradores, com as migrations aplicadas, o frontend HTTPS acessível, SMTP e o redirect `/auth/callback` configurados e a Edge Function `password-setup` publicada. Execute `npm ci` na tag instalada. Em um terminal de operação, crie `.local/first-admin-hosted.env` com permissão `0600`. Preencha `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` do mesmo projeto conferido no Dashboard, `APP_ORIGIN` da instalação HTTPS e `ICARUS_ADMIN_EMAIL` do responsável. Execute em um shell sem essas quatro variáveis exportadas para que os valores venham do arquivo privado. O comando registra somente o UUID e o status.

```sh
node --env-file=.local/first-admin-hosted.env --input-type=module <<'JS'
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APP_ORIGIN, ICARUS_ADMIN_EMAIL } = process.env;
const redirectTo = new URL('/auth/callback', APP_ORIGIN);
if (new URL(SUPABASE_URL).protocol !== 'https:' || redirectTo.protocol !== 'https:' ||
    !SUPABASE_SERVICE_ROLE_KEY || !ICARUS_ADMIN_EMAIL) {
  throw new Error('Confira a configuração privada do projeto, da origem e do titular.');
}
const auth = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).auth.admin;
const { data, error } = await auth.createUser({
  email: ICARUS_ADMIN_EMAIL,
  email_confirm: false,
  app_metadata: { icarus_server_created: true, icarus_password_setup_required: true },
});
if (error || !data.user) throw new Error('Criação recusada. Confira o projeto e o titular no Dashboard.');
console.log(`UUID criado: ${data.user.id}`);
const invite = await auth.inviteUserByEmail(ICARUS_ADMIN_EMAIL, { redirectTo: redirectTo.href });
if (invite.error || invite.data.user?.id !== data.user.id) {
  throw new Error('Convite sem confirmação para esse UUID. Confira o Auth e o SMTP.');
}
console.log('Convite solicitado. Aguarde a confirmação do titular.');
JS
```

Confirme o UUID no Dashboard de Auth. Se a criação deu certo e o envio falhou, confira a conta ainda não confirmada e reenvie o convite pelo Auth Admin para esse mesmo e-mail. O titular abre o convite, confirma o e-mail, define a primeira senha pela aplicação e testa o próprio login. [Criação de usuário](https://supabase.com/docs/reference/javascript/auth-admin-createuser) · [Convites do Auth](https://supabase.com/docs/guides/auth/users#inviting-users)

Só depois, o operador com acesso privilegiado ao SQL Editor do mesmo projeto substitui o UUID e o e-mail pelos valores conferidos. O bloco serializa a criação do primeiro admin, altera somente o perfil elegível daquele UUID e registra a ação na auditoria. Qualquer recusa aborta o bloco.

```sql
do $$
declare
  target_id constant uuid := '00000000-0000-0000-0000-000000000000';
  target_email constant text := 'responsavel@example.invalid';
begin
  lock table public.profiles in share row exclusive mode;
  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'Já existe um administrador nesta instalação.';
  end if;

  update public.profiles p
     set role = 'admin'
    from auth.users u
   where u.id = target_id and p.id = u.id and lower(u.email) = lower(target_email)
     and p.role = 'member' and not p.demo and not p.suspended
     and u.invited_at is not null and u.email_confirmed_at is not null
     and u.raw_app_meta_data @> '{"icarus_server_created": true, "icarus_password_setup_required": false}'::jsonb
     and not p.password_setup_required
     and exists (
       select 1 from public.audit_events e
       where e.actor_id = p.id and e.target_id = p.id and e.target_type = 'profiles'
         and e.action = 'password-setup-complete'
     );
  if not found then
    raise exception 'Confirme UUID, e-mail, convite e primeira senha do titular.';
  end if;
  perform app_private.audit(null, 'first-admin-bootstrap', 'profiles', target_id);
end $$;
```

Peça ao titular para entrar novamente e abrir o painel administrativo. Confirme a recusa em uma conta comum. A promoção mantém os grants e as políticas RLS da aplicação. Em Sua conta → Segurança, o administrador pode ativar o segundo fator recomendado. Com fator verificado, a aplicação exige AAL2 na sessão e no JWT.

O [modelo do GitHub Actions](ci/README.md) está em `docs/ci`. A ativação e a primeira execução com o SHA da entrega ainda dependem do proprietário. Guarde resultados de build, SQL e verificação nativa com o SHA avaliado.

## Convite automático pós-pagamento

Webhook persiste pagamento antes do HTTP200 e agenda o consumidor com `EdgeRuntime.waitUntil`. A outbox tem claim exclusivo, lease, tentativas e retry; sucesso do envio significa `sent`, sem confundir com confirmação de email, primeira senha ou acesso concedido. Falha definitiva sem envio volta a pending com backoff. Timeout/falha ambígua vira `uncertain`, sem reenvio automático cego; reconciliação reavalia `auth.users.invited_at`.

O worker `/functions/v1/process-invites` usa somente credencial de serviço e lê no máximo 20 registros devidos. No Supabase local, o cron pode usar o helper com a credencial lida do arquivo privado:

```cron
* * * * * cd /caminho/icarus && /caminho/node scripts/process-invites.mjs >> .local/invite-worker.log 2>&1
```

Criar o log600 antes de ativar cron. O cron local não foi instalado no sistema durante esta tarefa. O script lê o arquivo privado e imprime somente contador ou falha segura. Nenhum retry gera cobrança. Recuperação por pedido usa `recover-invites.ts`, com o mesmo claim, sem furar lease/estado sent/uncertain.

## Backup completo mínimo da aplicação

Os comandos abaixo consultam o Postgres e o Storage registrados no daemon dedicado. Pause as escritas por uma janela curta para capturar SQL e binários Storage.

```sh
node scripts/backup.mjs dump
node scripts/backup.mjs verify-restore
```

O primeiro comando produz `.local/backups/icarus.dump`, `icarus-storage.tar.gz` e manifesto de hashes600. O dump preserva owners e ACLs (REVOKE/GRANT); não usar `--no-privileges` no dump ou restore. O segundo restaura SQL em banco novo isolado e binários em diretório temporário isolado, compara contagens/hashes SQL, conteúdo binário, owners, RLS, policies, default ACLs e privilégios efetivos de todas as funções/tabelas dos schemas public/app_private/auth/storage para anon/authenticated/service_role. Preserva a origem e remove somente os destinos QA criados. O teste negativo `verify-restore --omit-acl-negative` deve falhar mesmo com linhas/binários iguais, comprovando que a guarda detecta a perda de grants.

O pacote contém aplicação/Auth/Storage/extensions e histórico nativo quando existente; não inclui serviços externos nem configuração/roles do cluster Supabase. O restore exige cluster Supabase compatível, roles nativas já criadas e operador `supabase_admin` privilegiado para preservar ownership/ACL. Não substituir roles nem afrouxar default privileges para fazê-lo passar. Para servidor futuro, manter também uma cópia criptografada separada dos secrets/configs e executar o mesmo ensaio de restauração com imagens/roles compatíveis.

Replay real deve ocorrer somente em destino novo isolado: instalar a mesma versão Supabase para criar roles/extensions, restaurar o dump sem sobrescrever origem, preencher o volume Storage do destino com o tar validado e apontar a API do destino. Não extrair o tar sobre o volume demo atual durante um ensaio. Comparar manifesto e `storage.objects` antes de liberar leituras; validar Auth/URLs e migrar para schema posterior só depois do restore.

Retenção, cópia fora da máquina, monitoração e SMTP externo são configuração operacional futura. Um ensaio local não prova backup diário/7dias, uptime99,5% ou homologação de fornecedores.
