# Changelog

## 2.17.0 · 2026-11-29

- O Icarus ganha o **Portal público**, desligado por padrão. Quando um admin liga o interruptor em Configurações → **Portal público**, a página inicial passa a ser o catálogo aberto para quem ainda não entrou, com os cursos publicados, a busca, a ordem e o título e a frase editáveis em **Topo do catálogo**. Cada curso ganha uma página pública em `/cursos/<curso>`, com a ementa, a nota a partir de 5 avaliações de alunos, os depoimentos marcados e os planos que liberam o curso, com **Comprar este curso** (um plano) ou **Comprar** (vários) levando ao checkout do plano. As aulas de prévia abrem sem conta em `/cursos/<curso>/<módulo>/~<aula>`, só com o vídeo e a descrição, e uma chamada para criar conta ou entrar. As aulas fechadas aparecem com cadeado e levam à tela de entrar, que volta à mesma aula depois do login. O topo mostra **Entrar** e, com o cadastro aberto, **Criar conta**. Quem já está conectado e abre um endereço público vai para a mesma página dentro da área, em `/app/...`, e os endereços `/app/...` não mudam. Rascunho, o conteúdo da aula que não é prévia, plano inativo e curso escondido nunca aparecem para o visitante.
- Com o trecho de [Portal público no servidor web](docs/operations.md#portal-público-no-servidor-web) instalado, cada página pública já sai no HTML com título, descrição, endereço canônico, Open Graph, Twitter card, dados estruturados (`ItemList` no catálogo, `Course` no curso e `BreadcrumbList` na aula) e o conteúdo visível, para o Google e as prévias de link do WhatsApp, LinkedIn e Facebook. A aplicação assume a página sem tela em branco. As páginas públicas passam a `index,follow`, e o resto da aplicação continua com `noindex`.
- Ao compartilhar o link do catálogo, de um curso ou de uma aula de prévia, aparece uma imagem de 1200 × 630 feita pela plataforma, no estilo do GitHub, com fundo na **Cor da marca** e, em branco, a logo branca (ou o nome da instalação), o título em até 3 linhas, uma linha da descrição e os números de aulas, duração e nota. A do catálogo usa o **Título do topo**. A imagem fica guardada no bucket `icarus-brand`, com o prefixo `share/`, e só é refeita quando o que ela mostra muda.
- O portal publica `/sitemap.xml`, com o catálogo, os cursos e as aulas de prévia públicos, e `/robots.txt`, que libera as páginas públicas e bloqueia `/app/` e `/admin/`. Com o portal desligado, os dois respondem 404.
- Plataforma e marca ganha **Cor da marca**, com seis amostras, o **Código da cor**, o seletor e uma prévia, com preto como padrão. O painel mostra o contraste do texto branco sobre a cor e recusa, também no servidor, código fora do formato `#RRGGBB` ou cor com contraste abaixo de 4,5:1.
- O editor do curso ganha **Esconder do portal público**, desmarcado por padrão. Marcado, o curso sai do catálogo aberto, do mapa do site e das páginas públicas, e as prévias dele não abrem para visitantes. Para os membros nada muda. A marcação da aula de prévia passa a se chamar **Aula de prévia liberada aos membros e, com o portal ligado, aos visitantes**.
- Com o portal ligado, os depoimentos marcados em **Avaliações**, inclusive os de antes, aparecem para qualquer visitante na página pública do curso, com o primeiro nome e a inicial do sobrenome. O aviso do formulário de avaliação do curso e do convite passa a ser "Seu comentário pode aparecer como depoimento na página do curso, aberta ao público, com seu primeiro nome e a inicial do sobrenome." Com o portal desligado, fica o aviso de antes.
- A mídia da aula de prévia sem conta passa pela Edge `media`, com URL de 120 segundos e limite de 30 pedidos por minuto por IP e 600 por minuto na instalação.
- A Central de ajuda ganha o artigo da equipe "Abrir os cursos ao público" e a seção "Escolher a cor da marca" no artigo da marca. Os artigos de criação de curso e de avaliações e, para o aluno, os de acesso e cursos passam a explicar o portal, e o do certificado passa a citar a marcação da aula de prévia pelo nome novo. O tour do painel ganha o passo do **Portal público** e cita a cor no passo da marca.
- Para atualizar da 2.16.0, aplique as migrations `202611290007` e `202611290008`, publique as Edge Functions `media` e `portal` desta revisão (a `portal` é nova, com `verify_jwt = false`, como no `config.toml`) e então publique o frontend. A `checkout` mudou só para importar de um arquivo comum o cálculo da chave do limite por IP, sem mudar o comportamento, e não precisa ser republicada. Para visitantes e membros, nada muda até um admin ligar o **Portal público**. Quando for ligar o portal, acrescente antes o trecho de [Portal público no servidor web](docs/operations.md#portal-público-no-servidor-web), com a Edge `portal` já publicada, para o Google e as redes sociais verem as páginas. Com o portal desligado, o trecho não é necessário e só poria a Edge na frente de todo acesso a `/`, inclusive dos membros. Veja [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.16.0 · 2026-11-29

- O curso bloqueado mostra os planos que o liberam. Com um plano, aparece um cartão com o nome, os meses de acesso, a parcela de 12 vezes, o valor à vista e o botão **Comprar este curso**, que leva direto ao checkout daquele plano. Com vários, um cartão por plano com **Comprar**, do mais barato ao mais caro. O módulo com regra própria faz o mesmo com **Comprar este módulo**, e a aula bloqueada mostra os planos do curso ou do módulo que a trava. Entram só planos ativos e com preço da regra **Planos selecionados**. Quem já tem acesso e a equipe não veem os botões. Curso por assinatura ativa, ou sem plano ativo para comprar, continua com **Ver planos disponíveis**.
- O plano ganha **Mostrar na lista de planos**, marcado por padrão. Desmarcado, o plano sai da aba **Assinatura** do aluno e do checkout aberto sem plano escolhido, mas continua à venda pelo link `/checkout?plano=` e pelo **Comprar** do curso ou do módulo que ele libera. A lista de **Planos** do painel mostra o selo **Fora da lista**, e as regras de acesso de cursos, módulos, materiais e espaços continuam oferecendo o plano para marcar. Plano inativo não é vendido em lugar nenhum, dentro ou fora da lista.
- Admin e instrutor passam a ver o módulo com regra própria liberado, sem cadeado, como as aulas dele já abriam para a equipe.
- O editor do plano passa a abrir **Parcelamento sem juros no cartão** como está gravado. Antes, a lista do painel não trazia essa marcação, o editor abria desmarcado e salvar o plano apagava o sem juros.
- A Central de ajuda ganha "Vender um curso avulso" no artigo de planos e explica **Mostrar na lista de planos**, os botões **Comprar** na regra de acesso do curso e, para o aluno, o que fazer diante do cadeado.
- Para atualizar da 2.15.0, aplique a migration `202611290006` e então publique o frontend. Nenhuma Edge Function muda. Veja [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.15.0 · 2026-11-29

- Todo botão e formulário que grava passa a ignorar o segundo clique de um clique duplo. Enquanto o envio está em andamento, o botão fica inativo e mostra o andamento; depois de um envio confirmado, um novo clique só vale depois de 1 segundo. Antes, com o servidor respondendo rápido, o segundo clique chegava depois da resposta e gravava de novo: uma segunda avaliação, um depoimento ligado e desligado, uma presença confirmada e cancelada. Se o envio falha, o botão libera na hora para tentar de novo. Vale para os formulários e para os botões de ação da área do aluno e do painel, inclusive os interruptores (avanço automático, depoimento, módulos, preferências de notificação), o favorito da aula, **Marcar como concluída**, **Salvar ponto de retomada**, **Quero ser avisado**, **Marcar como lida**, **Salvar foco**, **Salvar foto**, **Testar conexão** e o editor de apresentação da aula. Interruptores e ícones mantêm o foco no controle enquanto gravam. No guia da tela, o segundo clique de um clique duplo em **Concluir** não vota em **Sim** nem em **Não**. Um teste novo varre as telas e recusa, com arquivo e linha, clique ou envio cujo handler seja assíncrono escrito no lugar, seja uma função assíncrona do mesmo arquivo passada por nome, chame uma função assíncrona do mesmo arquivo ou chame o servidor direto (`rpc`, `edge`, `fetch`, `invoke` ou `mutate`) sem passar por esse caminho. Três handlers locais ficam de fora, com o motivo no teste: copiar para a área de transferência, o Picture-in-Picture do vídeo e o link que marca a notificação como lida.
- Ao enviar uma avaliação, o formulário dá lugar à mensagem **Sua avaliação foi enviada.**, com as estrelas e o comentário enviados. No bloco **Avalie esta aula**, quem já avaliou vê a própria avaliação com o botão **Editar avaliação**, que reabre o formulário preenchido, e **Cancelar** volta à avaliação salva sem gravar. No convite e no diálogo da página do curso, o sucesso aparece no próprio diálogo com o botão **Fechar**, e o X continua. Fechar depois de enviar não conta como **Pular**.
- O cabeçalho do convite de avaliação mostra o ícone da instalação, o mesmo da aba do navegador enviado em **Plataforma e marca**, num quadrado de cantos arredondados. Sem ícone cadastrado, fica a logo.
- Para atualizar da 2.14.x, publique só o frontend. Nenhuma migration nem Edge Function muda.

## 2.14.1 · 2026-11-29

- No convite de avaliação, **Enviar avaliação** e **Pular** deixam de ficar presos ao pé do diálogo. Em celular com pouca altura útil, com a barra do navegador ou o teclado aberto, a faixa fixa cobria o aviso de que o comentário pode aparecer como depoimento. Agora, quando o convite não cabe na tela, o aluno rola e passa pelo aviso antes de chegar aos botões. Em 360 × 760 o convite continua cabendo inteiro.
- Para atualizar da 2.14.0, publique só o frontend. Nenhuma migration nem Edge Function muda.

## 2.14.0 · 2026-11-28

- Os alunos passam a avaliar aulas, cursos e encontros ao vivo com 1 a 5 estrelas e um comentário opcional de até 2.000 caracteres. Só alunos avaliam, uma vez por item, e podem editar a nota depois. Avaliar exige o acesso atual ao item, e com o módulo Encontros ao vivo desligado os encontros não recebem avaliação.
- A aula concluída mostra o bloco **Avalie esta aula** abaixo do título, já com a nota e o comentário de quem avaliou antes. Com o avanço automático ligado, a contagem de 5 segundos no fim do vídeo mostra só as estrelas. Avaliar ali não cancela a contagem, e o comentário fica para quando o aluno voltar à aula.
- A partir de 30% das aulas concluídas, ou na conclusão do curso com todas as aulas obrigatórias concluídas, a página do curso ganha o botão **Avaliar curso**, que vira **Editar avaliação** depois da primeira nota. O formulário avisa que o comentário pode aparecer como depoimento na página do curso, com o primeiro nome e a inicial do sobrenome.
- Um convite de avaliação aparece nos momentos certos, nunca dentro da aula e no máximo um por visita. O de curso chega uma vez ao passar de 30% das aulas e outra na conclusão, com todas as aulas obrigatórias concluídas, na tela seguinte fora da aula; quem já tinha avaliado recebe o cartão preenchido para atualizar, sem pontos novos. O de encontro chega para quem confirmou presença ou pediu o link da sala, depois do término e por até 7 dias. **Pular** não pergunta de novo naquele marco, e pular a conclusão encerra também o convite dos 30%. A plataforma passa a registrar o primeiro pedido do link da sala de cada aluno, sem mudar a abertura do link.
- O ranking ganha **Avaliar uma aula** (2 pontos), **Avaliar um encontro** (3 pontos) e **Avaliar um curso** (10 pontos). Cada item pontua uma vez, qualquer que seja a nota, e editar a avaliação não pontua de novo. Valem as mesmas regras dos outros pontos, só para alunos não suspensos.
- O painel ganha a tela **Avaliações**, no grupo Conteúdo, para admin e instrutor. Ela filtra por tipo, curso e período e mostra a média, o total, a distribuição das estrelas e a lista de notas e comentários com o nome do aluno. Só o admin liga **Mostrar como depoimento** nos comentários de curso, e a marcação fica na auditoria. Se o aluno editar o comentário, o depoimento sai do ar até o admin marcar de novo, e o painel recusa publicar um texto que mudou depois de aberto.
- A vitrine de cursos e a página do curso mostram as estrelas, a média com uma casa e a contagem, como "4,8 · 23 avaliações", a partir de 5 avaliações de alunos. A página do curso mostra até 6 depoimentos escolhidos pelo admin, com o primeiro nome e a inicial do sobrenome. Avaliações da equipe e de contas suspensas não entram na média, nos depoimentos nem no painel, e as de contas de demonstração só contam para quem também é conta de demonstração. A média de aula e a de encontro ficam só no painel.
- A exclusão definitiva de uma aula apaga também as avaliações dela e os pontos dessas avaliações, e o resumo da **Zona de perigo** passa a contar as avaliações que saem. A exportação de dados do titular inclui as avaliações (`ratings`), as entradas em encontros (`live_event_joins`) e os convites pulados (`rating_prompt_dismissals`).
- A Central de ajuda ganha o artigo da equipe "Acompanhar as avaliações dos alunos" e, para o aluno, os passos de avaliar a aula, o curso e o encontro, além dos pontos novos no artigo do ranking. O tour do painel ganha dois passos na tela Avaliações.
- Para atualizar da 2.13.0, aplique as migrations `202611290001` a `202611290005` e então publique o frontend. Nenhuma Edge Function muda nesta versão. Depois da atualização, os alunos que já passaram de 30% das aulas ou concluíram cursos existentes recebem os convites desses cursos, um por visita, até avaliar ou pular cada um. Veja [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.13.0 · 2026-11-28

- Um material pode ficar em várias aulas, e o vínculo pode ser trocado a qualquer momento. No editor do material, o campo **Aula vinculada** virou o grupo **Aulas vinculadas**, com caixas de seleção agrupadas por curso e módulo, o campo **Filtrar aulas** e a contagem de aulas selecionadas. Aula arquivada já vinculada continua na lista com o selo Arquivado, e a lista de arquivos mostra em quantas aulas cada material está. Material com aulas abre para quem tem acesso a pelo menos uma delas, além da pasta e do plano.
- O editor da aula ganha o bloco **Materiais da aula**. Soltar um arquivo ali cria o material já vinculado à aula, aberto a todos os membros que veem a aula, porque quem controla o acesso é ela. Se o envio falhar, o material fica como rascunho sem arquivo, com **Reenviar arquivo**. Cada material da lista tem **Editar em Materiais** e **Desvincular**. Material que fica sem nenhuma aula volta para rascunho.
- Aulas, seções, módulos, materiais e pastas de materiais podem ser excluídos para sempre pela **Zona de perigo**, no fim do editor de cada um. Antes de confirmar, o painel mostra quantas seções, aulas, materiais e subpastas serão apagados, quantos alunos perdem o progresso e quantos comentários saem, com o aviso "Não dá para desfazer. Certificados já emitidos continuam válidos." Os arquivos saem também do armazenamento. A aula excluída deixa de ser exigida para o certificado sem gerar um segundo certificado para quem já tinha, e a verificação dos certificados emitidos continua funcionando. Admin e instrutor podem excluir, como já podiam editar e arquivar.
- **Arquivar registro** e **Restaurar registro** deixam de pedir senha. A confirmação passa a ser uma janela do design system, e o servidor continua conferindo o papel, o limite por minuto e a auditoria.
- A barra lateral do painel e da área do aluno pode ser recolhida no computador com **Recolher menu** e **Expandir menu**. Recolhida, ela mostra só os ícones, e o nome de cada item aparece ao passar o mouse ou ao focar pelo teclado. O navegador guarda a escolha, separada para o painel e para a área do aluno. O rodapé da barra (Área do aluno, Central de ajuda, Sair e, no aluno, Configurações, painel e tema) fica fixo, e só a navegação rola.
- Em **Estrutura e aulas**, com **Reordenar** ligado, módulos, seções e aulas da mesma seção podem ser arrastados pela alça. As setas Subir e Descer continuam para teclado e toque.
- Todo envio de arquivo segue o mesmo modelo de área de arraste, com "Arraste o arquivo aqui", o botão **Selecionar arquivo**, os tipos e limites aceitos e o nome e o tamanho do arquivo escolhido. Escolher ou soltar já inicia o envio; o recorte da foto de perfil, a prévia da logo e o print do feedback mantêm a confirmação própria. Em tela de toque aparecem só o botão e a dica. Vale para capa do curso, material, imagem da publicação, anexo do suporte, foto de perfil, logos, ícone, assinatura e print do feedback.
- Os links de ajuda dentro do sistema abrem o artigo numa janela, sem sair da tela. O botão **Abrir em uma nova janela** abre o mesmo artigo na Central de ajuda em outra aba, e o link para outro artigo troca o conteúdo da janela, com Voltar. O item Central de ajuda do menu e o link da tela de entrada continuam abrindo a página.
- Os formulários guardam um rascunho no navegador enquanto a pessoa digita. Se a aba fechar ou cair, o formulário oferece **Recuperar rascunho** e **Descartar**. O rascunho some ao salvar, ao descartar, ao sair da conta e depois de 7 dias. Senhas, credenciais de integração, arquivos, as telas de entrada, segundo fator e checkout, a ficha do membro, os pedidos de privacidade e os motivos de moderação nunca entram no rascunho.
- O filtro de aulas perdeu o contorno escuro que ficava fora do design system, e outros contornos com cor fixa passaram a usar os tokens. Na busca do aluno, a lupa ganha fundo preto e ícone branco no tema claro, e o inverso no escuro.
- A lista de cursos ganha o botão **Editar apresentação**, que mostra as aulas do curso por módulo e leva ao editor de apresentação de cada uma.
- O editor da aula ganha **Buscar no Bunny**, que procura os vídeos da biblioteca do Bunny Stream pelo título e preenche o ID e a duração. A chave do Bunny fica só no servidor. Sem o Bunny configurado com a chave da API do Stream, o botão não aparece.
- A plataforma deixa de receber vídeo. O envio de MP4 saiu da aula, do material e do anexo do suporte, e o servidor recusa qualquer vídeo com "A plataforma não recebe vídeo. Use o Bunny Stream ou o YouTube." Aulas e materiais com vídeo já enviado continuam tocando e baixando.
- Criar conta, Recuperar acesso e Reenviar confirmação mostram, no lugar do formulário, uma tela com "Confira seu email" e o endereço digitado. O texto continua sem dizer se o email tem conta.
- A aula ganha a opção **Avançar para a próxima aula automaticamente**, desligada por padrão e guardada na conta do aluno. Ligada, a tela vai para a próxima aula ao marcar a aula como concluída. No fim do vídeo, ela marca a conclusão e mostra a contagem de 5 segundos com **Ir agora** e **Cancelar**. Não avança quando não há próxima aula, quando o aluno não tem acesso a ela ou quando a conclusão emite o certificado. Vale para Bunny, YouTube e vídeos guardados na plataforma.
- A aba Assinatura do aluno mostra os planos em cartões, com a parcela de 12 vezes em destaque (preço dividido por 12, arredondado para cima no centavo), o valor à vista, os benefícios e o botão Assinar. Plano de preço zero aparece como Gratuito. Cada plano ganha a marcação **Parcelamento sem juros no cartão**, que só deve ficar ligada quando a conta do Asaas não repassa juros ao aluno. Sem ela, o cartão diz "em até 12x no cartão" e avisa que o valor final da parcela é confirmado no pagamento.
- Quem não tem foto de perfil passa a aparecer com a foto do Gravatar, buscada e guardada pelo servidor na primeira entrada, ou com uma imagem padrão gerada a partir da conta, sempre a mesma para cada pessoa. A foto enviada pelo aluno vale acima das duas. O hash do email vai ao Gravatar, da Automattic, e a política de privacidade da instalação deve dizer isso, como explica o [guia de operação](docs/operations.md#instalação-hospedada-e-recursos-comerciais).
- Para atualizar da 2.12.0, aplique as migrations `202611280001` a `202611280007`, publique as Edge Functions `upload`, `capabilities` e `media` e então publique o frontend. A `202611280001` copia o vínculo atual de cada material para a tabela nova antes de remover a coluna antiga. Veja [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.12.0 · 2026-11-27

- Imagens e PDFs são otimizados no navegador antes do envio, sem o admin fazer nada além de escolher o arquivo. A imagem é regravada em WebP de alta qualidade, com a transparência preservada (no Safari, que não gera WebP, em JPEG com fundo branco). Quando não cabe no limite, a foto é reduzida pela área, a até 2560 × 2560, 1920 × 1920 ou 1600 × 1600 px, e a qualidade desce de 0,9 a 0,8; prints altos mantêm a largura. O PDF passa por compressão sem perda, que não toca texto, links nem imagens. Se o resultado não ficar menor, ou se algo falhar, vai o arquivo original. Imagem animada, PDF assinado e PDF criptografado seguem como estão. A tela mostra quanto o arquivo diminuiu.
- Vale para capa de curso, imagem de publicação, anexo de suporte, material e print do feedback. Material ganha o tipo Imagem WebP, e o tipo do material acompanha o arquivo enviado. A foto de perfil aceita original até 20 MB e sobe só o recorte. Vídeo da aula não muda.
- A tela aceita original de até 20 MB e o servidor guarda só o arquivo otimizado, com limite rígido de 500 KB para imagem e 5 MB para PDF e para o print do feedback. Acima disso, mesmo depois de otimizado, o envio é recusado com o tamanho obtido. A Edge Function `upload` e o banco recusam o que chegar acima desses limites. ZIP, TXT, MP4 e MP3 mantêm os limites anteriores. Os arquivos já enviados não mudam.
- Para atualizar da 2.11.0, aplique a migration `202611270001_upload_limits.sql`, publique a Edge Function `upload` e então publique o frontend. Acrescente `'wasm-unsafe-eval'` ao `script-src` da CSP, como no [guia de operação](docs/operations.md); sem isso, os PDFs sobem sem otimizar.

## 2.11.0 · 2026-11-26

- A aula aceita vídeo do YouTube. No editor da aula, o campo **Vídeo do Bunny ou link do YouTube** recebe o link colado do YouTube, e a plataforma guarda só o código do vídeo. O vídeo toca dentro da aula pelo player do YouTube sem cookies e só aparece para quem tem acesso à aula. O banco passa a recusar valores fora dos formatos do Bunny e do YouTube.
- Na vitrine de cursos, a capa do cartão leva ao curso, como o título.
- Na aba selecionada do editor de curso, o hover deixava texto escuro sobre fundo escuro. Agora ela mantém o tom claro.
- As telas do painel seguem um padrão só: trilha, título e conteúdo na mesma margem e na largura toda, um estilo de indicador e um painel de filtros com espaço entre os campos. Membros, Pedidos, Planos, Feedbacks, Suporte, Encontros, Dashboard e Analytics foram alinhados.
- A aba de anotações da aula mostrava o rótulo duas vezes.
- Para atualizar da 2.10.1, aplique a migration `202611260018_lesson_youtube.sql`, publique a Edge Function `media` e então publique o frontend.

## 2.10.1 · 2026-11-26

- A aba Certificado de Configurações abria com o erro "cannot execute SELECT FOR UPDATE in a read-only transaction". A leitura do modelo estava marcada como função só de leitura, mas ela confere a sessão do admin, que precisa gravar. A migration `202611260017_certificate_defaults_volatile.sql` corrige a marcação, e um teste novo recusa qualquer RPC que confira sessão marcada assim.
- Para atualizar da 2.10.0, aplique a migration `202611260017`. Não há Edge Function nem frontend novos.

## 2.10.0 · 2026-11-26

- A Central de ajuda foi reescrita. São 45 artigos em 11 assuntos, com passos numerados, o nome exato de cada botão, dicas, alertas e uma lista de saídas para quando algo não funciona. A página inicial mostra os assuntos em cartões, e a busca passa a ler o texto inteiro de cada artigo.
- Os artigos de Integrações mostram telas reais do Asaas, do Bunny Stream e do Cloudflare Turnstile, com números marcando onde pegar cada chave e token. Chaves, e-mails, domínios, nomes, números de conta e métricas das imagens são de exemplo.
- A equipe ganha artigos por tarefa, como criar um curso do zero, colocar vídeo em uma aula, publicar materiais, moderar a comunidade e atender chamados. Os artigos de um módulo desligado continuam visíveis para a equipe, que segue preparando o conteúdo no painel.
- Os links Ajuda da administração e Ajuda completa abrem o artigo da tela em que a pessoa está. Os endereços dos artigos antigos foram mantidos.
- A Central de ajuda é carregada sob demanda. O primeiro acesso de quem só assiste às aulas fica mais leve.
- Quem abre sem sessão o endereço de um artigo da equipe vê um convite para entrar e volta ao mesmo artigo depois do login. O conteúdo não aparece antes disso.
- O endereço (slug) de curso, módulo, aula e plano é montado sozinho a partir do título. O campo corrige o que for digitado ou colado, mantendo só letras minúsculas, números e hífens, e deixa de recusar o envio por formato. Em item já salvo, trocar o título não muda o endereço.
- A capa do curso aceita PNG, JPG ou WebP de até 500 KB. O navegador avisa antes do envio e o servidor recusa arquivos maiores. Os demais envios de imagem mantêm o limite de 5 MiB.
- O editor do curso mostra a capa como ela aparece na lista de cursos, na página do curso e no tablet, e permite escolher o foco do corte com um clique na imagem ou pelos controles. O ponto escolhido continua visível na vitrine, na página do curso e no início da aula.
- Seções passam a ser opcionais. O botão **Adicionar aula** aparece direto no módulo, e a aula entra numa seção automática que não aparece para o aluno nem para a equipe. Quem quiser agrupar continua usando **Adicionar seção**. Cursos existentes não mudam.
- Configurações ganha a aba Certificado, com o modelo global de responsável, cargo e assinatura. Cada curso escolhe entre **Usar o modelo global** e **Personalizar só este curso**. Curso novo começa no modelo, e quem já tinha responsável preenchido continua personalizado. Mudar o modelo vale para os próximos certificados; os já emitidos mantêm o que foi gravado na emissão.
- Para atualizar da 2.9.0, aplique as migrations `202611260014_course_cover_focus.sql`, `202611260015_default_sections.sql` e `202611260016_certificate_defaults.sql`, publique as Edge Functions `upload` e `media` desta versão e então publique o frontend. As capas já enviadas continuam valendo e nascem com o foco no centro. Veja o [guia de operação](docs/operations.md) e o [guia da ajuda](docs/help/README.md).

## 2.9.0 · 2026-11-26

- A logo colorida, a logo branca e o ícone da instalação aceitam SVG de até 500 KB. O servidor mantém apenas desenho com referências internas, remove margens vazias, centraliza o favicon e guarda a proporção das logos.
- A prévia de Plataforma e marca mostra os encaixes nos dois temas e avisa sobre proporções extremas, texto que deve virar curva e baixo contraste no escuro. O PNG e o PDF do certificado usam a logo colorida em resolução ampliada para SVG.
- Para atualizar da 2.8.0, aplique a migration `202611260013_installation_brand_svg.sql`, atualize a Edge `upload` e publique o frontend. Veja o [guia de operação](docs/operations.md#atualizar-de-versão).

## 2.8.0 · 2026-11-26

- Asaas e Bunny Stream podem ser configurados no painel. As chaves ficam no Supabase Vault, com precedência para as variáveis do servidor. O Asaas separa Sandbox e Produção, oferece teste de conexão e token do webhook por ambiente e exige confirmação para ativar cobranças de produção.
- O checkout preserva o ambiente do pedido, exige Turnstile em instalações de produção e limita as novas reservas a 60 por minuto. O evento de pagamento do checkout só libera acesso após conferência do pagamento na API do Asaas. As cobranças de produção exigem senha, 2FA e teste recente das credenciais atuais.
- O checkout valida o destino pelo ambiente do pedido. O teste de conexão exige segundo fator e permite até 10 tentativas por administrador por minuto. O webhook e a consulta pública de disponibilidade usam cache de até 60 segundos na Edge.
- Recuperação de acesso orienta quem abre a redefinição sem sessão e indica a ação certa quando um link expira. O título e o foco acompanham o conteúdo carregado após a navegação. O cabeçalho das telas públicas mantém a ajuda ao lado da marca no celular.
- Ajustes na ementa e no progresso dos módulos, no relógio e contraste do player, nas opções de materiais, nos caminhos para assinatura, nos selos da comunidade e na lista de chamados. Estados vazios e de carregamento têm tratamento compartilhado e os controles seguem o mesmo padrão nos dois temas.
- O painel ganha busca por área conforme o papel da equipe. É possível reordenar espaços e perguntas do primeiro acesso, corrigir a URL de um episódio sem perder sua identidade e abrir a estrutura de um curso diretamente da lista. O editor reúne estado, acesso e certificado no cabeçalho e separa os dados do curso da publicação e da capa.
- O seletor de arquivo da plataforma mostra a ação e o arquivo selecionado em português, com foco visível e envio disponível após a escolha.
- O banco aplica limite por minuto às listas do aluno e limite adicional por hora à confirmação de senha. Remove contadores, nonces e sessões expiradas em lotes e mantém o histórico da auditoria. Reservas de foto recusam arquivos fora de JPG ou PNG de até 500 KB. Certificados legados usam somente assinatura do armazenamento oficial na tela, no PNG e no PDF.
- O [guia de operação](docs/operations.md) inclui o monitoramento dos limites do checkout, a atualização do Docker a partir da 0.2.0, a configuração das integrações e os cabeçalhos do frontend hospedado. Na atualização da 2.7.0, aplique as quatro migrations novas, atualize as Edge Functions e então publique o frontend da mesma versão.

## 2.7.0 · 2026-11-25

- Área do aluno com navegação consistente no desktop e no celular. A barra inferior prioriza Materiais no quinto atalho e usa o próximo módulo disponível quando necessário.
- Página do curso com Começar ou Continuar, materiais com o nome da pasta, assinatura com destaque para o plano atual e botão Assinar, e chamados com identificação das respostas da equipe.
- Central de ajuda integrada à área de membros para quem está com sessão. A consulta pública continua disponível, com grupos de artigos e busca que tolera acentos. O voto confirma o envio.
- Encontros restritos mostram título e convidado. Os links da sala e da gravação continuam sujeitos à autorização do servidor.
- Checkout sem plano oferece as opções publicadas. O link para entrar preserva o pedido depois do login.
- Para atualizar da 2.6.0, aplique a migration `202611250009_student_experience.sql` e gere o frontend. Veja [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.6.0 · 2026-11-25

- Dashboard, Analytics, Membros, Planos, Pedidos, Encontros, Podcasts, Suporte, Feedbacks e os editores passam a usar o padrão de Equipe, com trilha, título, descrição e ações no cabeçalho. A navegação agrupa as áreas por tarefa e a marca leva à primeira tela disponível do painel.
- Dashboard e Analytics exibem apenas indicadores com fonte de dados. Planos apresenta as contagens de ativos e inativos do resultado completo, com edição de preço em reais.
- Membros permite filtrar por papel, plano vigente e situação. O atalho da tela Equipe aplica o filtro de equipe. Apenas o admin recebe e-mail no diretório e na ficha, com autorização na RPC.
- Pedidos aceita busca por identificador ou valor em reais. Suporte filtra todos os chamados por assunto, prioridade e situação. Indicadores e exportação usam o resultado completo do filtro. As exportações CSV feitas pela tela de Membros ou Pedidos registram o administrador, a data, o tipo, os demais filtros e se a busca foi preenchida. Uma falha no registro impede a geração. O limite é de 10 exportações por minuto por administrador.
- Na Comunidade, publicações e respostas abrem nos pendentes, com aprovação direta e motivo nas demais ações aplicáveis. A fila única de comentários permite a admins e moderadores revisar também aulas pagas, independentemente do plano. A leitura do conteúdo da aula continua sujeita às permissões do curso.
- A auditoria apresenta nomes, ações em português e links para os registros disponíveis. Sem busca, o servidor pagina os eventos antes de montar os rótulos. Materiais mostra tipos de arquivo e tamanhos legíveis.
- Podcasts e masterclasses podem ser arquivados e restaurados como rascunho. Feedbacks mostra contagens por situação, abas e detalhe lateral.
- Atualização da 2.5.1: aplique `202611250006` a `202611250008` e gere o frontend. As Edge Functions da 2.5.1 continuam compatíveis. Veja [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.5.1 · 2026-11-25

Correções da auditoria de telas de 25/nov/2026, com o padrão aplicado na origem para valer em todas as telas.

- Player: quando o vídeo ou o áudio não carrega, o botão Tentar carregar aparece nos dois temas (no claro ficava branco sobre branco) e o aluno lê "Não foi possível carregar o vídeo agora. Tente de novo; se continuar, avise o suporte." no lugar da mensagem técnica de configuração. No celular, o palco cresce com o aviso e o botão não é mais cortado.
- Página do módulo: aulas, duração e progresso passam a ser os do próprio módulo. Antes mostravam os números do curso inteiro.
- Bloqueios com título e saída. A conta suspensa, que o servidor recusa, deixa de ver só "Acesso indisponível." solto na tela: vê a moldura da plataforma, o título Acesso indisponível, a explicação de que a conta está suspensa ou sem acesso e Sair e usar outra conta. Acesso negado da equipe ganha o título Acesso restrito e Voltar ao painel na primeira área do papel. A página inexistente dentro do painel volta ao painel, e o onboarding obrigatório oferece Sair e usar outra conta.
- A tela de denúncias mostra o título, o trecho e o autor do conteúdo denunciado, com o link Abrir publicação. Só administradores veem quem denunciou. As denúncias pendentes vêm primeiro e são as únicas com a ação Concluir análise.
- Pedidos LGPD em Configurações → Privacidade: a lista mostra o titular com link para a ficha e os tipos e situações em português (Exportação de dados, Exclusão de conta; Recebido, Em análise, Concluído, Recusado). O admin registra o atendimento com a nova situação e o motivo, pela RPC `app_admin_set_privacy_request`, só em pedidos abertos e com auditoria `privacy:<situação>`. O registro não exporta nem exclui dados.
- Um padrão de erro para todas as telas: aviso de erro, erro de campo e erro de ação usam a cor de erro do tema, no lugar das cópias por tela. A queda passageira do servidor (`PGRST000` a `PGRST003`) passa a dizer "O servidor não respondeu agora. Tente novamente em instantes.", e não mais que a operação está indisponível na instalação. Erros do login, do cadastro e da redefinição de senha que chegavam em inglês ganham frase em português. No catálogo, a seção Lançamento em breve some quando falha, sem repetir o erro e o botão. O estado vazio perdeu a linha solta e a meia largura, e o esqueleto de carregamento pulsa de leve (parado com movimento reduzido).
- Título de página em todas as telas, inclusive as públicas (título da tela e nome da instalação), e foco no título ao trocar de tela pública. O título do painel e da Conta deixa de abrir com contorno de foco.
- Cadastro fechado mostra um único aviso e não oferece mais o formulário. O aceite obrigatório dos termos, no cadastro e no checkout, mostra "Marque esta opção para continuar." ligado ao próprio campo.
- Botões e selos não partem mais palavras ao meio (Editar em Podcasts no celular, selos do feed escuro, cartões do onboarding). Microtexto do currículo da aula com 11 px e contraste de 4,5:1 nos dois temas, e o filtro do currículo com texto de 16 px.
- Atualização da 2.5.0: aplique a migration `202611250005` e gere o frontend da tag. Não há Edge Function nova. Faça backup e siga [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.5.0 · 2026-11-25

- Módulos da plataforma em Configurações → Módulos. O admin liga e desliga, cada um por um interruptor em AJAX com a explicação do que deixa de aparecer: Comunidade, Materiais (a biblioteca), Podcasts e masterclasses, Ranking, Encontros ao vivo, Suporte, Central de ajuda e Feedback dos alunos. Cursos e Certificados são o núcleo da plataforma: aparecem na tela como Sempre ativo, sem interruptor, e não têm bloqueio nem pausa de emissão. Instalações novas e atualizadas começam com tudo ligado, então nada muda sozinho.
- Decisão do Tibério (25/nov/2026): Certificados e as exportações de alunos fazem parte do núcleo e não são desligáveis.
- Desligar esconde e bloqueia, nunca apaga. O módulo sai do menu lateral, da gaveta e da barra do celular, do guia da tela, da Central de ajuda e dos links de outras telas. A rota do aluno mostra "Recurso indisponível" com volta aos cursos. No servidor, as RPCs do aluno recusam com "Este recurso está desativado nesta plataforma.", e as Edges `upload` e `media` recusam anexo de ticket, imagem de publicação, material da biblioteca e print de feedback. Religar devolve tudo com os dados intactos.
- A equipe de cada módulo segue usando o painel: o menu do admin mostra o selo Desativado e a tela traz um aviso com o caminho para religar. Moderadores, suporte e instrutores não são bloqueados no servidor nos módulos que atendem.
- Regras por módulo: com o Ranking desligado, os pontos continuam registrados, e com a Comunidade desligada "Como pontuar" esconde as linhas de publicação, resposta e curtida. Os comentários das aulas continuam com a Comunidade desligada, porque fazem parte de Cursos. Com Encontros ao vivo desligado, um link de sala que o aluno já recebeu continua abrindo fora da plataforma; para encerrar de fato, troque o link na própria sala. Os anexos de cada aula seguem com Cursos. A Central de ajuda desligada some também da tela de entrada; o guia de cada tela continua. Nenhuma exportação depende dos módulos: a de dados do membro (LGPD) e as de membros e pedidos do painel seguem completas. A busca global e o Analytics não mudam.
- Só admin muda os módulos, com AAL2 quando tem 2FA, e cada troca fica na auditoria (`enable` ou `disable`, alvo `module_<chave>`). O estado sai como booleanos em `app_public_context` e `app_bootstrap`.
- Configurações padronizadas. Onboarding, Documentos legais e Privacidade usavam um título genérico e abas em botões contornados, sem trilha nem descrição, e as listas ficavam fora de cartão. Agora as oito abas usam a mesma página da Equipe e controle de acesso: trilha, título próprio, descrição, ação principal à direita (Adicionar pergunta, Nova versão) e a barra de abas segmentada, que cabe numa linha em 1280 px, com listas, busca, vazio, erro e paginação em cartões.
- Conteúdo, Materiais e Comunidade do painel seguem o mesmo padrão das Configurações: trilha, título com descrição, ação principal à direita (Criar curso, Novo material, Comentários de aula), abas segmentadas na Comunidade e listas, pastas, espaços e editores em cartões. Em Conteúdo, o botão Buscar deixou de quebrar em duas linhas em 1280 px: o campo crescia e espremia o botão, que agora não encolhe abaixo do texto em nenhuma busca.
- A busca e a paginação das listas do painel mantêm a aba e os filtros da URL. Antes, buscar em Documentos legais ou Privacidade voltava para Onboarding, e buscar em Respostas ou Denúncias da moderação voltava para Publicações.
- Atualização da 2.4.0: aplique a migration `202611250004` e gere o frontend da tag. Não há Edge Function nova: o bloqueio das Edges vem do banco. Faça backup e siga [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.4.0 · 2026-11-25

- Logo da instalação em Configurações → Plataforma e marca. O admin envia a logo colorida, para fundo claro, e a branca, para fundo escuro, em PNG ou WebP de até 500 KB, com mínimo de 240 × 60 px e recomendação de 960 × 240 px com fundo transparente. Cada versão tem prévia nos dois temas antes de salvar, salvar, trocar e remover, tudo em AJAX. O navegador e a Edge `upload` conferem o conteúdo real do arquivo, o tamanho e as dimensões; SVG, arquivo renomeado e imagem fora do limite são recusados com 422.
- A logo substitui a do Icarus e o nome em texto no menu do aluno e do admin, no topo do celular, nas telas de entrar, cadastrar, recuperar senha, checkout, ajuda e onboarding, na verificação e no documento do certificado e no PNG e PDF exportados. O tema escuro usa a branca; sem ela, a colorida vale nos dois temas. Sem nenhuma, nada muda.
- Ícone da plataforma (favicon) em Plataforma e marca: PNG quadrado de 180 × 180 a 4096 px, recomendado 512 × 512 px, até 500 KB, com prévia, salvar, trocar e remover. Ele vai para o `link rel="icon"` e o `apple-touch-icon` de todas as telas, inclusive antes do login. Sem ícone enviado, vale o novo ícone padrão do Icarus, feito do símbolo da marca, que fica branco nas abas escuras.
- Assinatura do certificado na aba Certificado do curso, no lugar da URL livre: um admin envia o PNG com fundo transparente, até 500 KB, de 200 × 60 a 2000 px, recomendado 600 × 200 px, com prévia, salvar, trocar e remover. Nome e cargo do responsável continuam os mesmos campos. A assinatura aparece acima do nome no certificado, na tela, na verificação pública e no PNG e PDF. O certificado guarda a assinatura da emissão: trocar ou remover a do curso vale para os próximos, e o arquivo de quem já recebeu fica. A URL livre deixa de existir: a migration limpa a dos cursos e o banco recusa uma nova por qualquer caminho, inclusive a RPC de admin. Certificados já emitidos com URL mantêm a deles no PNG e no PDF, e a verificação pública só mostra assinatura enviada como PNG, sem carregar endereço externo.
- "Emitido por" no certificado usa o nome da instalação em vez de "Icarus" fixo, na área do aluno, em `/certificado` e em `/verificar`, e o PNG e o PDF trazem "Emitido em … por" com o mesmo nome. Sem nome configurado, continua "Icarus".
- Logo, ícone e assinatura ficam no bucket público `icarus-brand`, só da marca e sem listagem. Só a Edge grava, depois de o banco conferir o papel de admin e, como nas demais ações de admin, a sessão AAL2 quando o admin tem 2FA ativo, com limite de 10 envios por minuto e auditoria. Cada envio ganha endereço novo, então a troca aparece sem cache velho, e o arquivo anterior só é apagado depois de o banco apontar para o novo. A URL antiga pode continuar no cache da CDN e dos navegadores até expirar: não envie imagem que não possa ser pública. A migration não altera um bucket `icarus-brand` que já exista com outra configuração; ela para com uma mensagem clara.
- Uma URL vazia deixou de ser tratada como endereço válido: antes ela virava a própria página e aparecia como imagem quebrada.
- Atualização da 2.3.0: aplique a migration `202611250003`. Cursos que usavam a URL de assinatura passam a emitir sem imagem até um admin enviar o PNG na aba Certificado. Depois, publique a Edge `upload` e gere o frontend da tag. Se o seu servidor define uma Content Security Policy, inclua a origem do Supabase em `img-src`. Faça backup e siga [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.3.0 · 2026-11-25

- Lembrar por 15 dias na tela do código de dois fatores. Com a caixa marcada, o navegador continua conectado, mesmo parado, até 15 dias depois do login, sem senha nem código. Sem a caixa, nada muda: a sessão termina após 2 horas sem uso (30 minutos para a equipe). Vale para todos os papéis, inclusive admin e equipe, com a caixa desmarcada por padrão. Não marque em computador compartilhado: até o fim dos 15 dias, quem abrir aquele navegador entra sem senha nem código. O limite fica no banco: a RPC `app_remember_session` só marca a sessão quando ela está em AAL2 e o Auth registrou o código dela há menos de 5 minutos, conta os 15 dias da criação da sessão e não os prolonga. O AAL2 continua exigido no SQL e nas Edge Functions, e Sair encerra a sessão em todos os aparelhos.
- Badge Admin dourada com coroa no cartão da conta, no menu do celular e nas publicações da comunidade. No cartão, ela ocupa o lugar do plano, porque o admin acessa todo o conteúdo sem plano. Membros com plano e sem plano continuam como antes.
- Seletores com a seta do design system. O `select` usava a seta nativa do navegador, colada à borda direita. Agora todos os seletores mostram o mesmo chevron nos dois temas, com o respiro igual ao do lado esquerdo e sem mudar de tamanho. Continuam nativos para teclado e leitor de tela. No Analytics, o seletor de curso usa a mesma seta e passa a ter 44 px, como os demais.
- Controles nativos no padrão: o botão de escolher arquivo segue os botões do design system, o controle de recorte da foto usa a cor de ação e o "x" das buscas fica cinza.
- Administração no fim do menu da área de membros, logo abaixo de Configurações, também no celular. Vale igualmente para os atalhos de instrutor, moderação e suporte.
- Atualização da 2.2.3: aplique a migration `202611250002` e gere o frontend da tag. Não há Edge Function nova. Faça backup e siga [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.2.3 · 2026-11-25

- Fundo contínuo na área de conteúdo. O catálogo pintava o cinza só num bloco de 1280 px com a altura do conteúdo, e sobravam faixas brancas ao lado e abaixo dele em telas largas ou com poucos cursos. No tema escuro, as faixas ficavam pretas, também em Materiais, Certificados e Encontros. Agora o `main` cobre toda a área até o fim da tela, e o conteúdo continua na mesma largura e posição. O roteiro `tests/visual/demo-app.mjs` confere o fundo em 1920, 1280 e 360 px nos dois temas.
- Atualização da 2.2.2: gere o frontend da tag. Não há migration nem Edge Function nova.

## 2.2.2 · 2026-11-25

- Checkout com limite de tentativas por minuto: 5 por IP (só pelo `cf-connecting-ip`, IPv6 pelo /64), 5 por conta e 3 por email, inclusive o da conta logada. Trocar a `attempt_key` não abre mais pedidos e sessões no Asaas sem parar. Acima do limite, a resposta é 429.
- Turnstile no checkout quando o segredo `TURNSTILE_SECRET_KEY` estiver nos secrets das Edge Functions. O token é conferido no servidor antes do pedido e do Asaas. Sem resposta da Cloudflare, ou sem o script no navegador, a compra fica bloqueada com aviso para recarregar.
- A confirmação de senha da `reauthenticate` aceita 5 tentativas por minuto por usuário.
- Fora do modo local, a falta de `APP_ORIGIN` faz as Edge Functions responderem 503 `CONFIGURATION_REQUIRED`, em vez de levar convites e CORS para `http://127.0.0.1:8088`.
- Aviso de versão nova: uma consulta que não chegou ao GitHub (sem rede, bloqueada ou interrompida por recarga) não fica mais guardada como falha por 24 horas.
- Atualização da 2.2.1: aplique a migration `202611250001`, publique as Edge Functions e gere o frontend da tag. Faça backup e siga [Atualizar de versão](docs/operations.md#atualizar-de-versão).

## 2.2.1 · 2026-11-25

- Foto de perfil salva pelo botão Salvar foto, com aviso de foto pendente e proteção ao sair da tela. Antes, escolher a foto só criava a prévia, e Salvar perfil não a enviava. A foto aceita só JPG ou PNG de até 500 KB, conferidos no navegador pelo conteúdo real do arquivo e na Edge `upload`, que recusa o resto com 422.
- Aviso "Versão X disponível" no painel, só para admins, com as notas da Release e o roteiro de atualização. O navegador do admin consulta as Releases públicas do GitHub no máximo uma vez por dia; `VITE_ICARUS_UPDATE_REPO` troca o repositório, e vazia desliga o aviso. O admin pode dispensar o aviso daquela versão.
- Turnstile nas telas de entrar, cadastrar, recuperar senha e reenviar confirmação quando `VITE_TURNSTILE_SITE_KEY` estiver definido; o token segue para o CAPTCHA do Supabase Auth, que o confere no servidor. A confirmação de senha da Edge `reauthenticate` usa a chave de serviço, que o CAPTCHA do Auth não exige.
- Vitrine de cursos com retomada da aula pelo cartão, calendário personalizado no Dashboard e no Ranking, guia que ilumina o elemento de cada passo e logo oficial no painel. Ajustes de contraste, hierarquia e leitura no celular.
- Demonstração pública com as próprias telas do Icarus e dados fictícios, publicada no GitHub Pages.
- Atualização da 0.2.0: aplique as migrations `202611230039` e `202611230040`, publique as Edge Functions e gere o frontend da tag. O banco existente segue com os mesmos nomes de tabelas, sem recriar nada. Faça backup e siga [Atualizar de versão](docs/operations.md#atualizar-de-versão). Revisões não lançadas do `main` que usavam tabelas com prefixo `ica_` não seguem este caminho.

## 0.2.0 · Entrega 01

- Interface baseada no Stitch com componentes compartilhados, temas claro e escuro e navegação mobile em Catálogo, Fórum e Player.
- Busca autorizada, anúncios de lançamento, retomada, favoritos, notas privadas, comentários moderados e checklist de aulas. Materiais e certificados continuam protegidos pelo servidor.
- Encontros, Podcasts, Ranking preliminar, notificações internas e feedback com anexo privado. Ranking sem premiação configurada.
- Administração de conteúdo, pedidos, suporte, Marca, Dashboard e Analytics. Segundo fator opcional e recomendado para admins.
- Aulas de mesmo slug em seções diferentes têm endereços próprios por ID. O checkout visitante conserva o acesso temporário ao pedido no retorno ao mesmo navegador.
- Upgrade da versão 0.1.6 com migrations 021–038. Faça backup e siga o [guia de operação](docs/operations.md). Asaas em Sandbox, Bunny e SMTP externo dependem da configuração e da homologação de cada instalação.

## 0.1.6 · 2026-11-23

- Autor pode arquivar e restaurar sua publicação com confirmação AJAX, preservando texto, imagem, respostas, votos e histórico.
- Capacidades e origem do arquivamento são verificadas no servidor; a restauração própria não desfaz decisões administrativas nem aprova conteúdo pendente.
- Arquivamento, interações e finalização de imagem passam a serializar pelo tópico; conflitos com suspensão administrativa retornam erro recuperável.
- Ajuda e guia atualizados. Sem novas áreas principais, dependências ou ativação de integrações externas.

## 0.1.5 · 2026-11-23

- Vitrine de cursos aprovada integrada ao catálogo real, com destaque, capas tipográficas quando não cadastradas e fileiras horizontais.
- Retomada baseada no progresso confirmado pelo servidor; busca e paginação preservadas, com indicação do recorte de cada página.
- Acesso restrito e imagens privadas mantêm os controles existentes. Ajuda e guia acompanham a nova navegação.
- Sem dependências novas, migração de banco ou ativação de provedores externos.

## 0.1.4 · 2026-11-23

- Guia identificado e agrupado com a conta, com alvos visíveis no celular e retorno de foco ao pausar.
- Avaliação da ajuda separada do suporte; anexos e ações de certificados agrupados.
- Hierarquia das abas administrativas, grade de provedores, foco de editores e quebra de nomes longos corrigidos.
- Revisão de layout por famílias e verificações locais documentadas, sem mudança de permissões ou integrações.

## 0.1.3 · 2026-11-23

- Recuperação de senha junto do campo, cadastro em frase no rodapé e confirmação de email exibida somente quando o Auth indicar pendência.
- Destino interno, login AJAX e desafio MFA preservados; nenhum reenvio automático de email.


## 0.1.2 · 2026-11-23

- Ações de privacidade e confirmação administrativa agrupadas com espaçamento e quebra responsiva; política em linha própria.
- Materiais com download abaixo da descrição no celular; títulos e seções de conta/comunidade separados.
- Atalhos e disclosures com área mínima de 44px, identificação de membros sem nome e controles nativos coerentes com os temas Icarus.
- Mensagens públicas com largura de leitura, contraste de placeholders e checkboxes alinhados; ajuda e guia atualizados.
- Revisão visual documentada por superfície/estado e revisão independente de fonte; limites de dados, provedores e dispositivos físicos permanecem explícitos.

## 0.1.1 · 2026-11-23

- Login em painel delimitado, com botão principal de largura inteira e layout conferido a 360/1280px.
- Desafio 2FA no mesmo formulário AJAX do login, com foco no código, erro inline e destino interno preservado.
- 2FA opcional para todos os papéis: ativação em Sua conta → Segurança. Após ativado, AAL2 continua obrigatório no SQL e na Edge.
- Tema claro explícito na abertura; preferência escura continua por escolha do usuário. Preferências escuras criadas pelos testes na demo foram removidas.
- Migration19 altera somente a decisão de exigência MFA, sem novos grants; helper do primeiro administrador alinhado à ativação opcional.

## 0.1.0 — 2026-11-23

- Nova implementação React/TypeScript/Supabase após remoção da aplicação anterior.
- Design System Icarus, cursos e materiais privados, progresso e certificados.
- Comunidade com moderação humana, suporte em threads e administração.
- Auth nativo, primeira senha por convite, MFA, sessões e permissões no servidor.
- Integrações configuráveis, operação e demonstração locais; sem cobrança ou homologação externa implícita.
- Código original MIT, com licenças de terceiros preservadas.
