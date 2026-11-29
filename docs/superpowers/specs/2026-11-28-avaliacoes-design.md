# Avaliações de aulas, cursos e encontros com pontos no ranking

Desenho para o PR seguinte à 2.13.0. Ao começar o PR, copiar este arquivo para `docs/superpowers/specs/` no branch novo.

## Intenção

Tibério quer incentivar, nos momentos certos da jornada, a avaliação de cursos, aulas e encontros ao vivo, valendo pontos no ranking. A referência visual é o convite de avaliação da mentoria da Viver de IA: 1 a 5 estrelas, comentário opcional, "Enviar avaliação" e "Pular". As avaliações servem a dois públicos: a equipe, para melhorar o conteúdo, e os alunos, como prova social no catálogo.

## Objetivos

- O aluno avalia aula, curso e encontro ao vivo com 1 a 5 estrelas e comentário opcional.
- Convites nos momentos certos, sem interromper o estudo nem repetir pedidos.
- Avaliar vale pontos no ranking, uma vez por item, qualquer que seja a nota.
- Painel interno com média, contagem e comentários por curso, aula e encontro, com filtro e marcação de depoimento.
- Catálogo mostra estrelas e média do curso a partir de 5 avaliações, e a página do curso mostra os depoimentos escolhidos pelo admin.

## Não objetivos

- Comentários públicos de todos os alunos, fila de moderação e denúncia de avaliação.
- Média pública de aula ou de encontro.
- Pontos diferentes conforme a nota ou pelo tamanho do comentário.
- Avaliação de material, podcast ou publicação da comunidade.
- Pontos configuráveis pelo admin (os valores ficam fixos no ranking, como os atuais).

## Antiobjetivos

- Premiar nota alta, o que estimularia cinco estrelas automáticas.
- Modal no fim de cada aula, que quebraria o avanço automático da 2.13.0.
- Média pública formada por uma ou duas notas.
- Expor comentário de aluno sem escolha do admin.
- Contar avaliação de equipe, conta suspensa ou demo no ranking e na média pública.

## Restrições

- O formulário de avaliação de curso avisa, sob o comentário, que ele pode aparecer como depoimento na página do curso com o primeiro nome (decisão do Tibério). Não há caixa de autorização.
- Mesmas regras da 2.13.0: RLS e grants mínimos, funções com `p_actor_id` só para `service_role`, migrations com `begin;` e `commit;` em linhas próprias, recriar funções a partir da última definição, DS Icarus, 44 px, 360 px, dois temas, ajuda e tour junto da tela, demo respondendo a toda RPC nova.
- Ranking atual: tipos `post` (5), `reply` (3), `like` (1), `lesson` (8) e `certificate` (15) em `app_private.ranking_events`, gravados por gatilho, uma vez por item, só para membros (`202611230033_ranking.sql`).
- Encontros ao vivo acontecem em Zoom ou Meet; o Icarus só sabe a confirmação de presença (`live_event_rsvps`) e o pedido do link (`app_live_event_link`), não quando o aluno sai da sala.
- A exclusão definitiva da 2.13.0 apaga aulas, seções e módulos (não encontros nem cursos). As avaliações dessas aulas saem por cascata, e os pontos de avaliação no ranking (sem chave estrangeira) precisam ser apagados explicitamente em `app_admin_delete`, como já acontece com os pontos da aula.

## Abordagens consideradas

- **Escolhida: uma tabela `ratings` com uma coluna por alvo** (`lesson_id`, `course_id`, `event_id`, só uma preenchida, como `uploads` faz com `num_nonnulls`), chaves estrangeiras com `on delete cascade`. Um caminho só para gravar, pontuar, listar no painel e escolher depoimento; a exclusão definitiva leva as avaliações pela cascata e só precisa apagar os pontos de avaliação no ranking.
- Descartada: tabela genérica com tipo e ID do alvo em texto. Perde a integridade, e avaliação órfã contaria na média.
- Descartada: três tabelas separadas. Triplica funções, testes e painel sem ganho.

## Como funciona

### Dados

- `public.ratings(id, user_id, lesson_id, course_id, event_id, stars smallint 1..5, comment text até 2000, featured boolean default false, created_at, updated_at)`; exatamente um alvo; único por (usuário, alvo). RLS ligado e `revoke all`; acesso só por RPC.
- `app_rate(p_target text, p_id uuid, p_stars int, p_comment text)`: grava ou atualiza a avaliação do próprio aluno. Regras de quem pode avaliar:
  - aula: aula concluída pelo aluno;
  - curso: progresso de pelo menos 30% das aulas do curso (decisão do Tibério);
  - encontro: encontro publicado já terminado (`starts_at + duration_minutes`), até 7 dias depois, com presença confirmada ou link pedido.
- `app_rating_prompt_dismiss(p_target, p_id, p_milestone)`: registra "Pular" para não perguntar de novo naquele marco.
- Ranking ganha três tipos: `rating_lesson` (2 pontos), `rating_event` (3) e `rating_course` (10). Evento gravado só na primeira avaliação do item; atualizar a nota não pontua de novo. Mesmas condições de membro dos tipos atuais.
- Pedido do link do encontro passa a ser registrado (para saber quem entrou), sem mudar o comportamento do link.

### Quando pedir

- **Aula:** estrelas sempre visíveis no bloco de conclusão das aulas concluídas, com comentário opcional. Com o avanço automático ligado, a contagem de 5 segundos mostra só as estrelas (avaliar não cancela a contagem; o comentário fica para quando o aluno voltar à aula). Quando o botão avança na hora, a avaliação fica disponível ao voltar à aula. As estrelas da aula não contam como convite.
- **Curso:** convite no estilo da referência (cartão com estrelas, comentário, "Enviar avaliação" e "Pular") uma vez ao passar de 30% e uma vez na conclusão. O convite não aparece no momento da conclusão da aula: uma consulta de convites pendentes o mostra na próxima tela fora da aula (catálogo, página do curso ou início). Na conclusão, quem já avaliou aos 30% recebe o cartão preenchido para atualizar, sem novos pontos. "Pular" não pergunta de novo naquele marco. Além dos convites, a página do curso tem o botão "Avaliar curso" (ou "Editar avaliação") a partir de 30%.
- **Encontro:** o mesmo cartão a cada visita à área de membros depois do término, até avaliar ou pular, dentro de 7 dias, para quem confirmou presença ou pediu o link. Um convite por vez; se houver mais de um pendente, o mais recente. Fora do convite, encontros não têm outra entrada de avaliação.
- Nunca mais de um convite de avaliação por visita.

### Painel interno

- Nova tela "Avaliações" no menu Conteúdo do painel (Analytics continua só do admin porque tem dados financeiros), para admin e instrutor: filtros por tipo (curso, aula, encontro), por curso e por período; média, contagem e distribuição de estrelas; lista de comentários com nome do aluno, nota e data.
- No comentário de curso, só o admin liga "Mostrar como depoimento". Se o aluno editar um comentário já publicado, o depoimento sai do ar até o admin marcar de novo.

### Público

- Cartão do curso no catálogo e página do curso: estrelas e média com uma casa decimal e a contagem ("4,8 · 23 avaliações"), só com 5 avaliações ou mais de membros.
- Página do curso: até 6 depoimentos marcados pelo admin, com primeiro nome e inicial do sobrenome, estrelas e texto.

### Ajuda e tour

- Artigos do aluno (como avaliar e quanto vale no ranking) e da equipe (painel de avaliações e depoimentos). O artigo do ranking ganha os três tipos novos.

## Decisões de Tibério (28/nov/2026)

- As avaliações servem ao painel interno e ao catálogo (as duas).
- No catálogo, estrelas e média, mais depoimentos escolhidos pelo admin (opção B).
- O aluno avalia o curso a partir de 30% do curso, com convites aos 30% e na conclusão (opção B).
- Depoimento: só um aviso no formulário de que o comentário pode aparecer como depoimento com o primeiro nome; o admin escolhe entre os comentários de curso.

## Escolhas minhas, para Tibério conferir

- Pontos: aula 2, encontro 3, curso 10, uma vez por item; comentário não dá ponto extra.
- Média pública a partir de 5 avaliações; só média de curso é pública.
- Aula avaliável só depois de concluída; encontro só pelo convite, até 7 dias depois do fim.
- Curso com botão permanente "Avaliar curso" a partir de 30% e convite de atualização na conclusão, sem novos pontos.
- Painel de avaliações no menu Conteúdo, para admin e instrutor.
- Contagem do avanço automático mostra só estrelas.
- Estrelas dentro da contagem do avanço automático, sem cancelar a contagem.
- Depoimento mostra primeiro nome e inicial do sobrenome.
- Só o admin marca depoimento.

## Deixado para quem constrói

- Formato exato dos cartões e da distribuição de estrelas no painel, seguindo o DS.
- Como registrar o pedido do link do encontro sem atrasar a abertura.
- Índices para média e contagem por curso.

## Verificação

- Testes de banco: quem pode avaliar cada alvo, atualização sem novo ponto, pontos no ranking por tipo, cascata na exclusão definitiva, média pública só com 5 ou mais, depoimento só por admin, grants.
- Testes de tela: estrelas no fim da aula e na contagem, convites de 30% e conclusão, "Pular" por marco, convite do encontro, painel com filtros e depoimento, catálogo com e sem média.
- Navegador: aluno e admin, 360 e 1280 px, claro e escuro.
