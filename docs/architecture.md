# Mapa técnico do Icarus

O Icarus oferece área de membros e entrega de cursos online para empresas e infoprodutores. Cada instalação atende uma organização.

A aplicação usa React e Vite no navegador, Supabase Auth para identidade e PostgreSQL para autorizar operações e manter os dados. O frontend consulta RPCs pelo PostgREST. As Edge Functions coordenam operações que precisam de credenciais de servidor, integrações ou URLs temporárias para arquivos.

| Para consultar | Fonte |
| --- | --- |
| Tabelas, colunas, tipos, padrões, chaves e índices | [Dicionário de dados](data-dictionary.md) |
| Assinaturas, argumentos e formatos de resposta | [Contrato](CONTRACT.md) e [API](api.md) |
| Instalação, primeiro admin, credenciais e backup | [Guia de operação](operations.md) |
| Registro de rotas e clientes Supabase | [Rotas React](../src/main.tsx) e [cliente da aplicação](../src/api.ts) |

O mapa acompanha as migrations até a **040**. Os diagramas mostram as relações centrais. O dicionário lista todas as chaves estrangeiras efetivas, inclusive compostas e autorreferentes.

## Retomar aula

```mermaid
sequenceDiagram
    actor A as Aluno
    participant V as Vitrine e player
    participant D as RPCs do PostgreSQL
    participant E as Edge media
    participant S as Storage ou Bunny

    V->>D: app_catalog_showcase
    D-->>V: resume.target com aula, módulo e segundos
    A->>V: Retomar aula
    V->>D: app_course com o slug do curso
    D-->>V: Currículo que identifica a aula na rota
    V->>D: app_lesson com o ID da aula
    D-->>V: Acesso, conteúdo permitido e posição do titular
    opt Aula de áudio ou vídeo autorizada
        V->>E: media com tipo lesson e ID da aula
        E->>D: app_media_access com ator validado e ID
        E->>S: Gera ou solicita a URL temporária
        E-->>V: URL autorizada e validade
        V->>S: Abre a mídia na posição retornada por app_lesson
    end
    opt Salvar posição ou concluir
        V->>D: app_progress
        D-->>V: Progresso confirmado
    end
```

| Etapa | Função e dados principais | Onde o acesso é decidido |
| --- | --- | --- |
| **Antes do clique** | [`Catalog`](../src/pages/catalog.tsx) chama [`app_catalog_showcase`](../supabase/migrations/202611230040_course_showcase.sql). Lê `courses`, `modules`, `sections`, `lessons` e `lesson_progress` do titular. Procura o curso em andamento com atividade recente e escolhe uma aula pendente disponível. | `app_private.actor` resolve o titular pela sessão. `course_access` e `lesson_access` limitam o destino. A linha `resume` pode ser nula. |
| **Navegação após o clique** | [`courseLessonPath`](../src/course-paths.ts) monta `/app/cursos/:curso/:modulo/~<id-da-aula>`. [`LessonPage`](../src/pages/learning.tsx) consulta [`app_course`](../supabase/migrations/202611230002_learning.sql) e localiza a aula pelo ID dentro do módulo. O link carrega os identificadores da rota. | A RPC valida a sessão e monta o currículo com a publicação e os indicadores de acesso de cada item. O ID do link identifica a aula. |
| **Abertura da aula** | [`app_lesson`](../supabase/migrations/202611230002_learning.sql) lê a hierarquia do curso, `lesson_progress` e os metadados de `materials`. A posição vem de `lesson_progress.position_seconds` ou começa em zero. | `lesson_access` controla `can_access` e a entrega do corpo, da referência de mídia e dos materiais. Uma aula publicada pode aparecer no currículo com conteúdo bloqueado. |
| **Entrega da mídia** | A Edge [`media`](../supabase/functions/media/index.ts) chama [`app_media_access`](../supabase/migrations/202611230007_private_uploads.sql). Para a aula, verifica `lessons` e, quando há arquivo no Storage, o vínculo com `uploads` em estado `ready`. Devolve URL temporária do bucket `icarus-private` ou do Bunny. | O backend valida o usuário e a sessão antes de repetir `lesson_access`. A RPC de mídia é chamada com `service_role` pela Edge. |
| **Gravação** | [`app_progress`](../supabase/migrations/202611230028_certificate_profile_lock.sql) grava `lesson_progress` pela chave `(user_id, lesson_id)`. A conclusão pode gerar um registro em `certificates`. | Revalida sessão, acesso e publicação. O certificado segue a [regra de elegibilidade](../supabase/migrations/202611230015_certificate_eligibility.sql) do currículo obrigatório. |

A [regra de acesso à aula](../supabase/migrations/202611230001_core.sql) percorre curso, módulo, seção e aula. Para o aluno, considera a publicação dos quatro níveis, a indicação de prévia e, quando aplicável, o plano vigente. `subscriptions` fornece a vigência e a revogação. Admin e instrutor têm regras de edição e prévia no servidor. O percentual curricular exibido no catálogo acompanha as aulas publicadas. A elegibilidade do certificado usa as aulas obrigatórias.

## Outros fluxos

| Fluxo | Caminho no código | Dados e autorização |
| --- | --- | --- |
| Entrar, aceitar convite e recuperar acesso | [Acesso](../src/pages/access.tsx) e [sessão React](../src/auth.tsx) chamam Supabase Auth. Depois da autenticação, [`app_bootstrap`](../supabase/migrations/202611230034_installation_brand.sql) fornece perfil, planos e configurações. A Edge [`password-setup`](../supabase/functions/password-setup/index.ts) conclui a primeira senha. | `auth.users`, `auth.sessions`, `auth.mfa_factors`, `profiles` e `app_sessions`. [`actor`](../supabase/migrations/202611230016_member_mfa.sql) valida identidade, sessão, suspensão e etapa de acesso. [AAL2 é exigido quando a conta tem fator verificado](../supabase/migrations/202611230019_optional_mfa.sql). |
| Checkout e liberação de acesso | [Checkout](../src/pages/checkout.tsx) → `checkout` → `app_checkout_begin` e `app_checkout_gateway`. O `asaas-webhook` valida o evento e chama `app_process_payment`. A finalização usa `app_finalize_paid_order` no [processamento compartilhado](../supabase/functions/_shared/payment.ts). | `plans`, `orders`, `legal_acceptances`, `payment_events`, `invitation_outbox` e `subscriptions`. O backend confere pagamento e vínculo com a identidade. `order-status` exige titular ou recibo válido dentro da janela. [Contrato do pagamento](CONTRACT.md#funções-edge-integrações) |
| Comunidade e moderação | [Comunidade](../src/pages/community.tsx) → `app_feed`, `app_post`, `app_save_post`, `app_reply`, `app_vote`, `app_report` e `app_moderate`. | `spaces`, `posts`, `replies`, `votes`, `reports` e `moderation_events`. A leitura passa por `post_access`. Escritas verificam sessão, acesso ao espaço, autoria e papel de moderação conforme a operação. [SQL da comunidade](../supabase/migrations/202611230003_community_support.sql) |
| Suporte e arquivos privados | [Suporte](../src/pages/support.tsx) → `app_tickets`, `app_ticket`, `app_create_ticket` e `app_ticket_reply`. O envio passa pela Edge `upload` e a abertura por `media`. | `tickets`, `ticket_messages` e `uploads`. `ticket_access` controla a consulta e o anexo segundo titularidade ou papel autorizado. [SQL de arquivos](../supabase/migrations/202611230007_private_uploads.sql) |
| Módulos da plataforma | [Configurações → Módulos](../src/pages/admin.tsx) chama [`app_admin_set_module`](../supabase/migrations/202611250004_installation_modules.sql). [`modules.tsx`](../src/modules.tsx) lê os booleanos do bootstrap, esconde menu, atalhos, guia e links e mostra "Recurso indisponível" na rota do aluno; a [Central de ajuda](../src/pages/help.tsx) lê o contexto público. | `installation_modules` (chave e ligado). `require_module` e `module_open` recusam o aluno nas RPCs do módulo; `space_access`, `ticket_access` e `material_access` levam o bloqueio às Edges `upload` e `media`. A equipe do módulo passa. Cursos, Certificados e as exportações não dependem dos módulos. |
| Dashboard e Ranking | [Dashboard](../src/pages/admin-dashboard.tsx) → `app_admin_dashboard`. [Ranking](../src/pages/ranking.tsx) → `app_ranking`. Os dois usam o seletor de período compartilhado. | Dashboard agrega `profiles`, `orders`, `subscriptions`, `lesson_progress`, `posts` e `tickets` com gate de admin. Ranking usa `app_private.ranking_events` com sessão autenticada. Períodos personalizados usam dias inclusivos de Brasília. [SQL de períodos](../supabase/migrations/202611230039_report_periods.sql) |
| Logo, ícone e assinatura | [Plataforma e marca](../src/pages/admin-brand.tsx) e a aba Certificado do curso enviam o arquivo à Edge `upload` (`kind=brand-asset`), que confere tipo, tamanho e dimensões e chama [`app_brand_asset_begin` e `app_brand_asset_commit`](../supabase/migrations/202611250003_installation_brand_assets.sql). [BrandLogo](../src/brand.tsx) mostra a versão de cada tema no shell, nas telas públicas e no certificado, e `InstallationIcon` aplica o favicon. | `installation_brand.logo_light`, `logo_dark` e `icon`, `courses.signature_path` e `certificates.signature_path` (cópia da emissão) guardam o caminho no bucket público `icarus-brand`, gravado só pela Edge com a service role depois de conferir admin e AAL2. `app_public_context` e `app_bootstrap` expõem logos e ícone; `app_certificate` expõe a assinatura da emissão. |
| Tela de acesso | O admin salva a personalização inteira (layout, inverter, textos, cor do texto, fundo pronto ou imagem e logo exclusiva) numa requisição à Edge `upload` (`kind=access-screen`), que confere o formato e os arquivos, envia a logo e a imagem pelo [`app_brand_asset_begin`](../supabase/migrations/202611300001_access_screen.sql) e grava tudo de uma vez por `app_access_screen_commit`; recusa ou falha apaga os arquivos novos, e os antigos só saem depois do commit. [AccessLayout](../src/access-layout.tsx) desenha as telas de acesso com a personalização. | `installation_brand.access_*` guarda a personalização e os caminhos `access/logo-<uuid>` e `access/background-<uuid>` no bucket público `icarus-brand`, gravados só pela Edge com a service role depois de conferir admin e AAL2. `app_public_context().access_screen` é o único caminho até o visitante. |

## Relacionamentos

As setas vão da tabela que tem a chave estrangeira para a tabela referenciada. As etiquetas mostram as colunas de origem.

### Identidade, sessão e acesso pago

```mermaid
flowchart LR
    profiles -->|id| users["auth.users"]
    app_sessions -->|id| sessions["auth.sessions"]
    app_sessions -->|user_id| profiles
    reauth_nonces -->|session_id| app_sessions
    subscriptions -->|user_id| profiles
    subscriptions -->|plan_id| plans
    subscriptions -->|order_id| orders
    orders -->|user_id| profiles
    orders -->|plan_id| plans
    payment_events -->|order_id| orders
    invitation_outbox -->|order_id| orders
    legal_acceptances -->|legal_version_id| legal_versions
    legal_acceptances -->|order_id| orders
```

### Currículo, progresso e mídia

```mermaid
flowchart LR
    modules -->|course_id| courses
    sections -->|module_id| modules
    lessons -->|section_id| sections
    lesson_progress -->|lesson_id| lessons
    lesson_progress -->|user_id| profiles
    certificates -->|course_id| courses
    certificates -->|user_id| profiles
    lesson_presentations -->|lesson_id| lessons
    lesson_notes -->|lesson_id| lessons
    lesson_favorites -->|lesson_id| lessons
    lesson_comments -->|lesson_id| lessons
    material_lessons -->|material_id| materials
    material_lessons -->|lesson_id| lessons
    materials -->|folder_id| material_folders
    uploads -->|lesson_id| lessons
    uploads -->|material_id| materials
    uploads -->|course_id| courses
```

### Comunidade e suporte

```mermaid
flowchart LR
    posts -->|space_id| spaces
    posts -->|author_id| profiles
    replies -->|post_id| posts
    votes -->|post_id| posts
    votes -->|reply_id| replies
    reports -->|post_id| posts
    reports -->|reply_id| replies
    tickets -->|user_id| profiles
    ticket_messages -->|ticket_id| tickets
    uploads -->|ticket_id| tickets
    uploads -->|message_id| ticket_messages
    uploads -->|post_id| posts
    feedbacks -->|screenshot_id| uploads
```

O modelo também tem vínculos aplicados pelo código. Por exemplo, `courses.plan_ids` lista planos para a regra de acesso e o caminho de um arquivo em `uploads` identifica o objeto no Storage. As setas acima representam chaves declaradas no banco.

## Edge Functions

| Função | Uso | Autorização principal |
| --- | --- | --- |
| [`capabilities`](../supabase/functions/capabilities/index.ts) | Sinaliza se as integrações estão configuradas. | Resposta pública com indicadores. |
| [`checkout`](../supabase/functions/checkout/index.ts) | Valida e cria a tentativa de checkout hospedado no Asaas. | Visita anônima ou sessão validada, com validações do plano e do aceite legal no backend. |
| [`order-status`](../supabase/functions/order-status/index.ts) | Consulta o estado do pedido. | Titular autenticado ou recibo temporário do pedido. |
| [`asaas-webhook`](../supabase/functions/asaas-webhook/index.ts) | Recebe e valida o evento de pagamento. | Token dedicado do webhook e validação de pagamento no servidor. |
| [`process-invites`](../supabase/functions/process-invites/index.ts) | Reprocessa convites pendentes de pagamento. | Operação interna com credencial de servidor. |
| [`media`](../supabase/functions/media/index.ts) | Emite URLs temporárias de arquivos e vídeos. | Sessão e permissão sobre o recurso solicitado. A aula de prévia do portal (`kind=preview`) abre sem sessão, com limite por IP e por instalação e as regras de `app_portal_media`. |
| [`upload`](../supabase/functions/upload/index.ts) | Reserva, recebe ou finaliza arquivos privados. | Sessão, permissão sobre o recurso, tipo e tamanho. |
| [`reauthenticate`](../supabase/functions/reauthenticate/index.ts) | Confirma a identidade para operações sensíveis e emite comprovante temporário. | Sessão, nova validação de senha e MFA quando exigido. |
| [`password-setup`](../supabase/functions/password-setup/index.ts) | Conclui a primeira senha de uma conta convidada. | Sessão válida para essa etapa e verificação do estado da conta. |
| [`portal`](../supabase/functions/portal/index.ts) | Monta o HTML das páginas públicas do portal, o `sitemap.xml`, o `robots.txt`, as capas e as imagens de compartilhamento. | Pública. Só responde com o portal ligado, pelas RPCs do visitante com a chave pública; capa e imagem usam a credencial de serviço depois de o banco confirmar o curso público. |
| [`shelf`](../supabase/functions/shelf/index.ts) | Atualiza as estrelas e a data da última atualização dos itens da Prateleira pela API pública do GitHub, chamada pela página quando há item vencido. | Pública, sem dado do pedido. O banco escolhe até 10 itens vencidos e limita a 30 rodadas por minuto; as duas RPCs usam a credencial de serviço. |

O arquivo de configuração do Supabase neste repositório define `verify_jwt = false` para as onze funções. Quando há autenticação de usuário, o [cliente compartilhado](../supabase/functions/_shared/client.ts) valida o token pelo Auth e confirma a sessão no backend. Veja [a configuração do Supabase](../supabase/config.toml) e as regras de cada endpoint no [contrato](CONTRACT.md#funções-edge-integrações).

## Variáveis de configuração

| Lugar | Nomes | Finalidade |
| --- | --- | --- |
| Build do navegador | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Endereço e chave pública do projeto. |
| Runtime Edge | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Conexão dos clientes da Edge. A chave de serviço fica no servidor. |
| Runtime Edge | `APP_ORIGIN`, `ICARUS_MODE`, `ICARUS_PUBLIC_SUPABASE_URL` ou `SUPABASE_PUBLIC_URL` | Origem permitida, modo da instalação e endereço público para links do Storage. |
| Runtime Edge | `PORTAL_SHELL_URL` (opcional) | Endereço do `index.html` publicado que a Edge `portal` lê; sem ele, `APP_ORIGIN/index.html`. |
| Runtime Edge | `GITHUB_TOKEN` (opcional) | Token do GitHub, sem nenhuma permissão, que aumenta o limite de consultas da Edge `shelf`; sem ele, a API pública. |
| Asaas no servidor | `ASAAS_ENV`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `ASAAS_ITEM_IMAGE_BASE64` | Ambiente do checkout, credenciais e imagem do item. |
| Bunny no servidor | `BUNNY_LIBRARY_ID`, `BUNNY_TOKEN_KEY`, `BUNNY_ALLOWED_DOMAIN` | Biblioteca, assinatura e domínio permitido para vídeo. |
| E-mail | `EMAIL_CONFIGURED` e configuração SMTP do Supabase Auth | Indicação de configuração na interface e transporte configurado no Auth. |

Veja os [nomes do frontend](../.env.example) e os [valores e locais de configuração](operations.md#edge-functions-e-secrets).

## Atualização do mapa

Quando mudar uma tabela, gere novamente o [dicionário](data-dictionary.md) a partir do banco de teste com as migrations aplicadas. Se a mudança alterar o caminho de uma ação, atualize o fluxo correspondente neste mapa e a assinatura no [contrato](CONTRACT.md).
