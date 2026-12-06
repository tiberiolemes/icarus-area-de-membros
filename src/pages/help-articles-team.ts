import type { HelpArticle } from "./help-content";

/** Artigos da equipe. Rótulos em negrito são os da tela: ao mudar uma tela, ajuste aqui. */
export const teamArticles: HelpArticle[] = [
  {
    slug: "administracao",
    category: "painel",
    title: "Conhecer o painel de administração",
    summary: "O painel é onde a equipe cria o conteúdo, cuida dos membros e ajusta a plataforma. Cada pessoa vê só as áreas do seu papel.",
    sections: [
      {
        title: "Entrar no painel",
        steps: [
          "Entre na plataforma com a sua conta da equipe.",
          "Procure o atalho no rodapé do menu, logo abaixo de **Configurações**. No celular, toque antes no botão de menu no topo.",
          "Clique no atalho do seu papel. Ele se chama **Administração** para administradores, **Painel de conteúdo** para instrutores, **Moderação** para moderadores e **Atendimento** para a equipe de suporte.",
        ],
        note: "Para voltar à visão do aluno, clique em **Área do aluno** no rodapé do menu do painel.",
      },
      {
        title: "Recolher o menu no computador",
        steps: [
          "Clique em **Recolher menu**, no topo da barra lateral. Passe o mouse sobre um ícone ou chegue a ele com **Tab** para ver seu nome.",
          "Clique em **Expandir menu** para voltar a ver todos os nomes. O navegador guarda a escolha do painel separadamente da área do aluno.",
        ],
        note: "**Área do aluno**, **Central de ajuda** e **Sair** ficam no rodapé do menu enquanto você rola a lista de áreas. Isso também vale no celular.",
      },
      {
        title: "O que há em cada grupo do menu",
        list: [
          "**Visão geral** traz o **Dashboard** e o **Analytics**.",
          "**Conteúdo** reúne **Cursos e aulas**, **Materiais**, **Avaliações** e, para administradores, a **Prateleira**, que pode ter outro nome nesta plataforma.",
          "**Alunos e vendas** tem **Membros**, **Planos** e **Pedidos**.",
          "**Engajamento** concentra **Encontros ao vivo**, **Podcasts**, **Comunidade** e **Comentários de aula**.",
          "**Operações** traz **Suporte** e **Feedbacks dos alunos**.",
          "**Configurações** fica no fim do menu e guarda os ajustes da plataforma.",
        ],
      },
      {
        title: "Achar uma área pelo nome",
        steps: [
          "Clique na lupa **Buscar no painel**, no topo.",
          "Digite parte do nome em **Nome da área**.",
          "Clique no resultado.",
        ],
      },
      {
        title: "Pedir ajuda dentro de cada tela",
        list: [
          "**Guia desta tela**, no topo, destaca as partes principais da página e explica o que elas fazem. Em algumas telas, ele mostra só o menu.",
          "**Ajuda da administração**, no fim de cada página, abre o artigo sobre aquela tela sem sair do painel.",
          "Use **Abrir em uma nova janela** para ler o artigo em outra aba e manter o painel aberto.",
        ],
      },
      {
        title: "Recuperar o que você digitou",
        intro: "Quando você edita um formulário compatível, o navegador guarda um rascunho depois de meio segundo sem digitar. Ao reabrir a mesma edição, clique em **Recuperar rascunho** para preencher os campos ou em **Descartar** para apagar a cópia. Revise os dados e clique no botão de salvar da tela para publicar a alteração.",
        note: "O rascunho fica neste navegador por até sete dias e é apagado ao salvar, descartar ou encerrar a sessão. Arquivos, senhas, a **Posição na lista** da estrutura do curso e dados de formulários sensíveis ficam de fora.",
      },
      {
        title: "Hábitos de quem administra",
        list: [
          "Salve antes de trocar de aba ou fechar um editor. O rascunho depende do navegador e não substitui o salvamento.",
          "A sessão da equipe termina depois de 30 minutos sem uso. Um minuto antes aparece o botão **Continuar conectado**.",
          "Quem usa a verificação em duas etapas e marca **Lembrar por 15 dias** ao entrar fica conectado por 15 dias, sem o limite de 30 minutos.",
          "Ações delicadas pedem a sua senha de novo. É uma proteção, e cada confirmação vale para uma ação.",
          "Ative a [verificação em duas etapas](/ajuda/verificacao-em-duas-etapas). Ela é exigida para mexer nas integrações.",
        ],
      },
      {
        title: "Quando um módulo está desligado",
        intro: "O item do menu ganha o selo **Desativado** e o topo da tela avisa que os alunos não veem aquele recurso. Você continua podendo preparar o conteúdo. Para religar, um administrador usa a [aba Módulos das Configurações](/ajuda/modulos).",
      },
      {
        title: "Quando sai uma versão nova",
        intro: "Administradores veem no topo do painel um aviso com o número da versão nova.",
        list: [
          "**Notas da versão** mostra o que mudou.",
          "**Como atualizar** abre o roteiro de atualização. Faça backup antes de atualizar.",
          "**Dispensar esta versão** esconde o aviso até a próxima versão, só neste navegador.",
        ],
      },
    ],
    trouble: [
      ["Aparece Acesso restrito", "Aquela tela não faz parte do seu papel. Peça a um administrador para rever o seu papel na ficha de membro."],
      ["O atalho do painel não aparece no menu", "A conta está com o papel de membro. Um administrador precisa alterar o papel em **Membros**."],
    ],
    related: ["equipe-e-papeis", "criar-curso", "integracoes"],
  },
  {
    slug: "equipe-e-papeis",
    category: "painel",
    title: "Definir quem faz o quê na equipe",
    summary: "O papel de cada pessoa decide o que ela enxerga no painel. Dê a cada um só o que o trabalho pede.",
    sections: [
      {
        title: "Os papéis",
        list: [
          "**Administrador** cuida de tudo, inclusive configurações, equipe, vendas e auditoria.",
          "**Instrutor** cria e publica cursos, aulas e materiais e acompanha as avaliações dos alunos.",
          "**Moderador** aprova publicações, respostas e comentários de aula e trata denúncias.",
          "**Suporte** responde aos chamados dos alunos.",
          "**Membro** é o aluno, sem acesso ao painel.",
        ],
        warn: "Papel e plano são coisas diferentes. O papel libera ferramentas do painel. Administradores e instrutores abrem todos os cursos, aulas e materiais sem plano, inclusive os rascunhos. Moderadores e suporte seguem as regras de acesso como qualquer aluno. Se precisarem assistir a um curso restrito, dê a eles um [plano como cortesia](/ajuda/membros).",
      },
      {
        title: "Consultar os papéis",
        steps: [
          "No painel, clique em **Configurações**.",
          "Abra a aba **Equipe**.",
          "Clique em **Gerenciar membros e equipe** para ver quem tem cada papel.",
        ],
      },
      {
        title: "Mudar o papel de alguém",
        intro: "A pessoa precisa ter uma conta na plataforma antes. A mudança encerra as sessões dela. No próximo acesso, ela já entra com o papel novo.",
        steps: [
          "Em **Membros**, clique em **Abrir ficha** na linha da pessoa.",
          "Em **Alterar acesso**, escolha o novo **Papel**.",
          "Escreva o **Motivo obrigatório** e clique em **Revisar alteração**.",
          "Confira o resumo em **Confirme a alteração** e clique em **Autorizar alteração crítica**.",
          "Digite a sua **Senha atual** e clique em **Confirmar e executar**.",
        ],
      },
    ],
    trouble: [
      ["Não consigo tirar o meu próprio papel de administrador", "É uma trava para a plataforma nunca ficar sem administrador. Outra conta administradora precisa fazer a mudança."],
    ],
    related: ["membros", "privacidade-e-auditoria", "administracao"],
  },
  {
    slug: "dashboard-e-analytics",
    category: "painel",
    title: "Acompanhar os números no Dashboard e no Analytics",
    summary: "O Dashboard resume vendas, aprendizado e atendimento. O Analytics mostra onde os alunos avançam e onde param em cada curso.",
    sections: [
      {
        title: "Abrir o Dashboard",
        steps: [
          "No painel, clique em **Dashboard**.",
          "Clique no botão de período. Ele começa em **Mês atual**.",
          "Escolha um atalho. Para um intervalo próprio, escolha **Personalizado**, informe as datas e clique em **Aplicar**.",
        ],
      },
      {
        title: "Ler os indicadores",
        intro: "As datas seguem o horário de Brasília e incluem o último dia do período. Cortesias não entram em receita nem em ativações.",
        list: [
          "**MRR equivalente** é a receita recorrente mensal. Soma o valor mensal das assinaturas pagas que estão valendo agora e não muda com o período.",
          "**Receita de pedidos** soma os pedidos pagos no período.",
          "**Vencimentos em 30 dias** conta os membros com acesso pago a vencer nos próximos 30 dias.",
          "**Membros novos e ativações pagas** compara quem chegou com quem começou a pagar.",
          "**Progresso da aprendizagem** mostra as conclusões de aula.",
          "**Suporte ao aluno** e **Comunidade** resumem chamados e publicações.",
          "**Pagamentos por método** separa Pix de cartão.",
        ],
      },
      {
        title: "Analisar um curso no Analytics",
        steps: [
          "Clique em **Analytics** no menu, ou em **Analisar cursos** dentro do Dashboard.",
          "Em **Curso selecionado**, escolha um curso publicado.",
          "Veja em **Jornada curricular** quantos alunos começaram, concluíram o primeiro módulo e terminaram o curso.",
          "Em **Diagnóstico por aula**, compare a taxa de conclusão de cada aula.",
        ],
        note: "Uma aula com conclusão bem abaixo das vizinhas merece uma revisão.",
      },
    ],
    trouble: [
      ["O Analytics diz que não há curso disponível", "Só cursos publicados entram na lista. Publique um curso e ele aparece em **Curso selecionado**."],
      ["O curso aparece, mas os números ficam zerados", "Ainda não há progresso de alunos. As contas da equipe ficam fora do cálculo, então assistir às aulas com a sua conta não muda os números."],
    ],
    related: ["pedidos", "membros"],
  },
  {
    slug: "criar-curso",
    category: "conteudo",
    title: "Criar um curso do zero",
    summary: "Um curso é feito de módulos, e cada módulo tem as suas aulas. Seções são opcionais e servem para agrupar aulas dentro de um módulo. Publique quando tudo estiver no lugar.",
    need: [
      "Uma conta de administrador ou instrutor.",
      "O título e a descrição do curso.",
      "Os vídeos das aulas, já enviados ao Bunny Stream ou publicados no YouTube.",
      "Os planos já criados, se o curso for restrito a alguns deles.",
    ],
    sections: [
      {
        title: "Criar o curso",
        steps: [
          "No painel, clique em **Cursos e aulas**.",
          "Clique em **Criar curso**.",
          {
            text: "Preencha o **Título**.",
            note: "O **Endereço (slug)**, que é o trecho do link do curso, é montado sozinho a partir do título, como em `marketing-do-zero`. Só mexa se quiser outro endereço. O campo aceita letras minúsculas, números e hífens e corrige na hora o que você digitar ou colar. Depois que o curso é salvo, trocar o título não muda o endereço.",
          },
          "Escreva a **Descrição do curso**.",
          "Deixe o **Estado** em **Rascunho** por enquanto.",
          "Escolha a **Regra de acesso**.",
          "Deixe **Esconder do portal público** desmarcado para o curso entrar no catálogo aberto quando o [portal público](/ajuda/portal-publico) estiver ligado. Marque para mantê-lo só para os membros.",
          "Clique em **Criar curso**, no topo da página. As abas **Estrutura e aulas** e **Certificado** são liberadas.",
        ],
      },
      {
        title: "Entender a regra de acesso",
        list: [
          "**Todos os membros** libera o curso para qualquer conta ativa.",
          "**Assinatura ativa** exige um plano em vigor, seja qual for.",
          "**Planos selecionados** exige um dos planos marcados em **Planos permitidos quando restrito**. O aluno sem acesso vê na página do curso os planos marcados que estão ativos e têm preço, cada um com o botão **Comprar**, que leva ao pagamento daquele plano. Com um plano só, o botão é **Comprar este curso**, e no módulo com regra própria, **Comprar este módulo**.",
          "**Herdar do curso** aparece só no módulo e é o padrão dele. Se você escolher outra opção no módulo, o aluno precisa atender à regra do curso e também à do módulo. Seções e aulas não têm regra própria.",
        ],
        warn: "Escolheu **Planos selecionados**? Marque pelo menos um plano. Sem nenhum marcado, nenhum aluno consegue entrar.",
      },
      {
        title: "Enviar a capa e ajustar o corte",
        intro: "A capa aparece na lista de cursos, na página do curso e no início das aulas que ainda usam vídeo enviado à plataforma. Cada lugar tem um formato, então a mesma imagem é recortada de jeitos diferentes.",
        steps: [
          "Na aba **Curso**, encontre **Capa do curso**.",
          "Arraste a imagem até a área **Arraste o arquivo aqui** ou clique em **Selecionar arquivo**. Vale PNG, JPG ou WebP de até 20 MB, e o ideal é uma imagem deitada, de 1600\u00a0×\u00a0900\u00a0px. A plataforma otimiza a imagem no envio, sem perda visível, e guarda só a versão otimizada, que precisa ficar com até 500 KB.",
          "O envio começa assim que você escolhe a imagem. Espere a mensagem **Arquivo enviado e associado ao registro**.",
          "Role até **Como a capa aparece** e confira as três prévias. **Lista de cursos e aula** mostra a imagem quase inteira. **Página do curso** corta as laterais. **Página do curso no tablet** corta o topo e a base.",
          "Se uma prévia cortar algo importante, vá até **Foco do corte** e clique na imagem, no ponto que precisa aparecer sempre. As prévias mudam na hora.",
          "Clique em **Salvar foco** e espere a mensagem **Foco salvo**.",
        ],
        list: [
          "**Foco horizontal** e **Foco vertical** fazem o mesmo ajuste do clique, também pelo teclado.",
          "O foco fica guardado no curso. Depois de trocar a capa, confira as prévias de novo.",
          "A capa é opcional. Sem ela, o curso aparece na lista com um cartão escuro e o título.",
        ],
        note: "Título e rostos perto das bordas costumam ser cortados na página do curso, nas laterais no computador e no topo e na base no tablet. Deixe o que importa mais ao centro da arte, ou leve o foco até ele.",
      },
      {
        title: "Montar a estrutura",
        steps: [
          "Abra a aba **Estrutura e aulas**.",
          "Clique em **Adicionar módulo**. Preencha o **Título** e clique em **Salvar conteúdo**.",
          "Dentro do módulo, clique em **Adicionar aula**. Preencha **Título** e **Duração em segundos** e clique em **Salvar conteúdo**.",
          "Repita para as demais aulas e módulos.",
        ],
        list: [
          "O **Endereço (slug)** do módulo e da aula também é montado sozinho a partir do título. Seções não têm endereço.",
          "**Posição na lista** define a ordem. O menor número aparece primeiro, a partir de 0, e o item novo já vem com a primeira posição livre, no fim da lista. Para mudar depois, edite o número ou use **Reordenar**, arrastando ou com as setas.",
          "**Importar lista de aulas**, dentro do módulo, cria várias aulas de uma vez: digite um título por linha, até 50. Todas entram como rascunho, na ordem digitada, e você completa vídeo e descrição depois.",
          "**Duplicar aula**, no editor da aula, cria uma cópia em rascunho com o título seguido de (cópia), a descrição e o tipo da original, sem vídeo, áudio nem materiais. O editor continua aberto, e o que você alterou nele sem salvar não entra na cópia.",
        ],
      },
      {
        title: "Agrupar aulas em seções",
        intro: "Seções são opcionais. Use quando um módulo tiver muitas aulas e ficar mais claro dividi-las em blocos, como Teoria e Prática.",
        steps: [
          "Dentro do módulo, clique em **Adicionar seção**. Preencha o **Título** e clique em **Salvar conteúdo**.",
          "Dentro da seção, clique em **Adicionar aula**.",
          "Preencha **Título** e **Duração em segundos** e clique em **Salvar conteúdo**.",
        ],
        list: [
          "As aulas criadas direto no módulo aparecem antes das seções, sem título de seção.",
          "Depois de criada, a aula não troca de seção nem passa do módulo para uma seção. Para mudar, crie a aula de novo no lugar certo e [arquive ou exclua](/ajuda/arquivar-conteudo) a antiga.",
        ],
      },
      {
        title: "Opções de cada aula",
        list: [
          "**Tipo de aula** define se ela é **Vídeo** ou **Texto**. O conteúdo da aula de texto é escrito em **Descrição da aula**.",
          "**Duração em segundos** soma na carga horária do certificado. Uma aula de 10 minutos tem 600 segundos.",
          "**Aula de prévia liberada aos membros e, com o portal ligado, aos visitantes** abre a aula para qualquer membro, mesmo sem plano. Com o [portal público](/ajuda/portal-publico) ligado, ela abre também para quem não tem conta, só com o vídeo e a descrição.",
          "**Obrigatória para o certificado** coloca a aula na lista exigida para o certificado. Ela já vem marcada em aulas novas.",
          "**Seção bônus**, no editor da seção, tira as aulas dela da exigência do certificado. Para ter aulas bônus, crie uma seção só para elas.",
        ],
        note: "Para anexar um arquivo a uma aula, use **Materiais da aula**, no próprio editor da aula, como explicado a seguir.",
      },
      {
        title: "Adicionar materiais à aula",
        intro: "O bloco **Materiais da aula** fica abaixo do formulário da aula e mostra os materiais vinculados a ela. Aula nova mostra **Salve a aula para adicionar materiais.** até você clicar em **Salvar conteúdo** pela primeira vez.",
        steps: [
          "Abra a aula pelo lápis e role até **Materiais da aula**.",
          "Arraste o arquivo até **Adicionar material** ou clique em **Selecionar arquivo**. Vale PDF, imagem, ZIP, TXT ou MP3, com os limites de [Publicar materiais para download](/ajuda/publicar-materiais).",
          "Espere a mensagem **Material enviado e publicado na aula**. O material aparece na lista com o nome do arquivo, sem a extensão.",
        ],
        list: [
          "O material criado aqui fica na raiz da biblioteca, com a regra **Todos os membros**. Quem controla o acesso é a aula, e o aluno só baixa o arquivo se puder abrir uma das aulas em que ele está.",
          "**Anexar material já cadastrado** lista os materiais da biblioteca que ainda não estão nesta aula. Escolha um e clique em **Anexar à aula**; os vínculos dele com outras aulas continuam.",
          "**Editar em Materiais** abre o material para trocar nome, descrição, pasta ou regra de acesso e para vincular outras aulas.",
          "**Desvincular** tira o material só desta aula. Se ele não estiver em nenhuma outra, volta para **Rascunho**.",
        ],
      },
      {
        title: "Mudar a ordem",
        steps: [
          "Clique em **Reordenar**. Módulos, seções e aulas ganham a alça de arrastar, com seis pontinhos, ao lado das setas.",
          "Arraste o item pela alça e solte sobre a linha do lugar onde ele deve ficar. Uma linha colorida mostra onde ele vai cair. Se preferir, use as setas **Subir** e **Descer**.",
          "Espere a nova ordem aparecer. Enquanto ela é salva, a alça fica apagada.",
          "Clique em **Reordenar** de novo para sair do modo de ordenação.",
        ],
        list: [
          "Cada item só muda de lugar dentro da própria lista. Uma aula não passa para outra seção nem para outro módulo arrastando.",
          "No celular e no tablet, a alça não aparece, porque a tela de toque não arrasta. Use as setas.",
          "Se a nova ordem não for salva, aparece um aviso e a estrutura volta à ordem que está gravada.",
        ],
      },
      {
        title: "Conferir e publicar",
        steps: [
          "Clique em **Prévia autorizada** para conferir a aparência do curso. A prévia mostra tudo para a equipe, inclusive o que está em **Rascunho**, e libera as aulas mesmo sem plano.",
          "Em cada aula, módulo e seção, clique no lápis, mude o **Estado** para **Publicado** e clique em **Salvar conteúdo**.",
          "Volte à aba **Curso**, mude o **Estado** para **Publicado** e clique em **Salvar curso**.",
          "Entre com uma conta de membro para ver o curso como o aluno vê. A prévia não serve para isso, porque mostra também os rascunhos.",
        ],
        warn: "O aluno só enxerga uma aula quando a aula, o módulo e o curso estão em **Publicado**. Se a aula estiver em uma seção, a seção também precisa estar. Se algo não aparecer, confira cada um. A seção não mostra o estado na lista, então abra o lápis dela para conferir.",
        note: "Para poupar trabalho, escolha **Publicado** já ao criar módulos, seções e aulas. Enquanto o curso estiver em **Rascunho**, nada aparece para o aluno.",
      },
    ],
    trouble: [
      ["Aparece o aviso de que já existe um registro com esses dados", "O **Endereço (slug)** já está em uso. Escreva outro no campo e salve de novo."],
      ["As aulas aparecem fora de ordem", "Os itens ficaram com a mesma **Posição na lista**. Clique em **Reordenar** e arrume arrastando pela alça ou com as setas."],
      ["Aparece o aviso de que, mesmo otimizada, a imagem passa de 500 KB", "A plataforma já reduz a imagem e a compressão em etapas, mas uma arte muito detalhada pode não caber. Exporte a arte de novo com 1600\u00a0×\u00a0900\u00a0px, em JPG ou WebP, e envie outra vez. Se o aviso for de arquivo acima de 20 MB, reduza a imagem antes de escolher."],
      ["A capa aparece cortada na página do curso", "No computador, a página do curso mostra a capa em um quadro quase quadrado, que corta as laterais. No tablet, ela vira uma faixa larga, que corta o topo e a base. Em **Capa do curso**, clique na imagem, no ponto que precisa aparecer, e depois em **Salvar foco**."],
      ["O curso não publica e cita o certificado", "Com o certificado ligado, o curso precisa do responsável preenchido e de pelo menos uma aula obrigatória publicada, com duração e que não seja de prévia. Veja [Configurar o certificado do curso](/ajuda/certificado-do-curso)."],
      ["Perdi o que estava digitando", "Trocar de aba ou fechar o editor descarta o que não foi salvo. Clique em **Salvar conteúdo** antes de sair."],
      ["O material aparece como Rascunho · Sem arquivo", "O envio do arquivo não terminou, e o material ficou em rascunho. Em **Materiais da aula**, clique em **Reenviar arquivo** na linha dele e escolha o arquivo de novo. Ao terminar, o material é publicado. Se não precisar mais dele, abra **Editar em Materiais** e use **Excluir para sempre**."],
      ["Quero apagar uma aula, uma seção ou um módulo", "Abra o item pelo lápis e, no fim do editor, use **Excluir para sempre** na **Zona de perigo**. A exclusão não tem volta e apaga o progresso dos alunos no item. Se ele ainda pode servir, prefira [arquivar](/ajuda/arquivar-conteudo), que tira do ar e pode ser desfeito."],
    ],
    related: ["video-da-aula", "apresentacao-da-aula", "certificado-do-curso", "publicar-materiais"],
  },
  {
    slug: "video-da-aula",
    category: "conteudo",
    title: "Colocar vídeo em uma aula",
    summary: "Há dois caminhos. Você pode hospedar o vídeo no Bunny Stream e informar o código dele, ou colar o link de um vídeo do YouTube. A plataforma não recebe vídeo.",
    sections: [
      {
        title: "Qual caminho escolher",
        list: [
          "**Bunny Stream** recebe o código de um vídeo hospedado lá. É o caminho indicado para conteúdo pago, e exige a [integração com o Bunny](/ajuda/integracao-bunny), configurada por um administrador.",
          "**YouTube** recebe o link de um vídeo publicado lá. Não precisa de integração. O vídeo toca dentro da aula, mas continua no YouTube.",
        ],
        note: "Aulas que já tinham vídeo enviado à plataforma continuam tocando enquanto o campo **Vídeo do Bunny ou link do YouTube** estiver vazio. Com qualquer valor nele, vale o vídeo do campo.",
      },
      {
        title: "Usar um vídeo do Bunny Stream",
        steps: [
          "No editor da aula, clique em **Buscar no Bunny**, logo abaixo de **Vídeo do Bunny ou link do YouTube**.",
          "Digite parte do título e clique na lupa. A lista mostra o título e a duração de cada vídeo, e **Processando** quando o Bunny ainda está preparando o vídeo.",
          "Clique em **Usar este vídeo**. O código do vídeo entra no campo, a **Duração em segundos** é preenchida com a do vídeo e a janela fecha.",
          "Confira a duração e clique em **Salvar conteúdo**.",
        ],
        list: [
          "O botão **Buscar no Bunny** só aparece com a [integração com o Bunny](/ajuda/integracao-bunny) configurada, incluindo a **Chave de API do Stream**. Sem ela, a dica do campo avisa quem precisa configurar.",
          "Vídeo em **Processando** ainda não tem duração. A plataforma mantém a que estava no campo, então preencha a **Duração em segundos** à mão.",
          "Também dá para colar o código à mão. No Bunny, copie o **Video ID**, que tem 36 caracteres, com letras, números e hífens, e cole em **Vídeo do Bunny ou link do YouTube**.",
        ],
      },
      {
        title: "Usar um vídeo do YouTube",
        steps: [
          "No YouTube, abra o vídeo e copie o link da barra de endereço ou do botão **Compartilhar**.",
          "No editor da aula, cole o link em **Vídeo do Bunny ou link do YouTube**.",
          "Preencha a **Duração em segundos** e clique em **Salvar conteúdo**. A plataforma guarda só o código do vídeo e, ao reabrir a aula, mostra o link de novo.",
        ],
        warn: "A plataforma só mostra o vídeo a quem tem acesso à aula, mas ele continua no YouTube. Um vídeo **Não listado** abre para qualquer pessoa que tenha o link, e um **Privado** não toca dentro da aula. Para conteúdo pago, prefira o Bunny Stream.",
      },
      {
        title: "Conferir",
        steps: [
          "Reabra a aula pelo lápis e clique em **Prévia autorizada da aula**.",
          "Veja se o vídeo toca do começo ao fim.",
        ],
      },
    ],
    trouble: [
      ["Não acho onde enviar o arquivo do vídeo", "A plataforma não recebe vídeo. Envie o arquivo ao Bunny Stream e cole o código dele na aula, ou publique no YouTube e cole o link."],
      ["O aluno vê que não foi possível carregar o vídeo", "No caminho do Bunny, confira se o código foi colado inteiro e se a integração está como **Configurado**. O editor não avisa quando o código está errado, então teste sempre pela prévia. No caminho do YouTube, confira se o vídeo está como **Público** ou **Não listado** e se a incorporação está permitida. Numa aula que já tinha vídeo enviado à plataforma, confira se **Vídeo do Bunny ou link do YouTube** está vazio."],
      ["Aparece o aviso para colar um link do YouTube ou o ID do Bunny", "O campo aceita só esses dois formatos. Links de outras plataformas, como Vimeo, não funcionam."],
      ["A busca no Bunny mostra um aviso em vez dos vídeos", "Se o aviso pedir para configurar o Bunny Stream, falta a chave de API em **Configurações > Integrações**. Se disser que a API recusou a chave, confira as credenciais salvas lá. Se disser que a API está indisponível, clique em **Tentar novamente** daqui a pouco. Enquanto isso, dá para colar o código do vídeo à mão."],
    ],
    related: ["criar-curso", "integracao-bunny", "apresentacao-da-aula"],
  },
  {
    slug: "apresentacao-da-aula",
    category: "conteudo",
    title: "Montar a apresentação da aula",
    summary: "A apresentação enriquece a aba Descrição com capítulos clicáveis, destaques, uma fórmula, um checklist e uma chamada final.",
    sections: [
      {
        title: "Abrir o editor",
        steps: [
          "Em **Cursos e aulas**, clique em **Editar apresentação** na linha do curso.",
          "Na janela **Escolha a aula**, as aulas aparecem agrupadas por módulo, na ordem da estrutura. Clique na aula que vai receber a apresentação.",
        ],
        list: [
          "Também dá para abrir pela aula. Na aba **Estrutura e aulas**, clique no lápis de uma aula já salva e depois em **Editar apresentação**.",
          "Aulas arquivadas não aparecem na janela nem têm o botão no editor da aula.",
          "Curso sem aulas mostra **Este curso ainda não tem aulas.** com o botão **Estrutura e aulas**, que leva direto para criar a primeira.",
        ],
      },
      {
        title: "O que dá para adicionar",
        list: [
          "**Subtítulo (opcional)** aparece logo abaixo do título da aula.",
          "**Capítulos** dividem o vídeo em trechos. O aluno clica e vai direto ao ponto.",
          "**Destaques** são cartões com as ideias principais.",
          "**Fórmula** apresenta um método ou uma conta em evidência.",
          "**Checklist** vira a lista de tarefas que o aluno marca.",
          "**Chamada para ação** fecha a aula com um botão para o WhatsApp. O link precisa ser oficial do WhatsApp, como os que começam com `https://wa.me/`.",
        ],
      },
      {
        title: "Cadastrar capítulos",
        steps: [
          "Em **Capítulos**, clique em **Adicionar capítulo**.",
          "Preencha o **Título do capítulo**.",
          "Em **Início em segundos**, informe onde o trecho começa. O minuto 2:30 é o segundo 150.",
          "Repita para os demais, sempre em ordem crescente.",
        ],
      },
      {
        title: "Salvar",
        steps: ["Clique em **Salvar apresentação**, no topo. O botão só fica ativo quando há mudança."],
        warn: "Remover um item do **Checklist** e salvar apaga as marcações que os alunos já fizeram nele. Editar o texto ou mudar a ordem preserva as marcações.",
      },
    ],
    trouble: [
      ["Aparece um erro no início do capítulo", "Cada capítulo precisa começar depois do anterior. Confira se os segundos estão em ordem crescente."],
    ],
    related: ["criar-curso", "video-da-aula"],
  },
  {
    slug: "certificado-do-curso",
    category: "conteudo",
    title: "Configurar o certificado do curso",
    summary: "Com o certificado ligado, o documento é emitido automaticamente quando o aluno conclui as aulas obrigatórias. Quem assina vem do modelo global ou de dados só daquele curso.",
    sections: [
      {
        title: "Definir o modelo global",
        intro: "O modelo vale para todo curso em **Usar o modelo global**. Só administradores editam o modelo.",
        steps: [
          "No painel, clique em **Configurações** e abra a aba **Certificado**.",
          "Preencha **Nome do responsável** e **Cargo do responsável**. São os dados de quem assina.",
          "Clique em **Salvar modelo**.",
          "No cartão **Assinatura**, arraste a imagem até a área de envio ou clique em **Selecionar arquivo**.",
          "Use um PNG com fundo transparente de até 500 KB. O tamanho recomendado é 600 × 200 px.",
          "Clique em **Salvar assinatura**.",
        ],
        warn: "A imagem da assinatura fica pública no certificado. Use uma rubrica feita para isso, nunca a assinatura que você usa em contratos.",
        note: "Mudar o modelo vale para os próximos certificados de todos os cursos que usam o modelo. Os já emitidos não mudam.",
      },
      {
        title: "Ligar o certificado no curso",
        steps: [
          "Em **Cursos e aulas**, abra o curso e a aba **Certificado**.",
          "Marque **Emitir certificado após as aulas obrigatórias**.",
          "Em **Responsável e assinatura**, deixe marcado **Usar o modelo global**. Todo curso novo começa assim.",
          "Confira o nome, o cargo e a assinatura do modelo, que aparecem logo abaixo.",
          "Clique em **Salvar configuração do certificado**.",
        ],
      },
      {
        title: "Personalizar só um curso",
        intro: "Use quando outra pessoa assina o certificado daquele curso.",
        steps: [
          "Na aba **Certificado** do curso, marque **Personalizar só este curso**. Os campos chegam preenchidos com o modelo.",
          "Edite **Nome do responsável** e **Cargo do responsável**.",
          "Clique em **Salvar configuração do certificado**.",
          "Se você for administrador, envie a assinatura do curso no cartão **Assinatura**. Arraste a imagem até a área de envio ou clique em **Selecionar arquivo**, e depois em **Salvar assinatura**.",
        ],
        note: "Para voltar ao padrão, marque **Usar o modelo global** e salve. A assinatura própria do curso fica guardada e volta se você personalizar de novo.",
      },
      {
        title: "O que precisa estar pronto para emitir",
        list: [
          "Pelo menos uma aula marcada como **Obrigatória para o certificado**, publicada e que não seja **Aula de prévia liberada aos membros e, com o portal ligado, aos visitantes**.",
          "A seção e o módulo dessa aula em **Publicado**. A seção não pode ser **Seção bônus**.",
          "**Duração em segundos** preenchida nas aulas obrigatórias. A soma vira a carga horária.",
          "Nome e cargo do responsável preenchidos, no modelo global ou no curso.",
        ],
      },
      {
        title: "O que o certificado mostra",
        list: [
          "O nome completo do aluno, o curso e a carga horária.",
          "A data de emissão e um código de verificação.",
          "O nome da plataforma em **Emitido por**, a assinatura e o responsável.",
        ],
        warn: "Certificados já emitidos não mudam. Uma alteração aqui só vale para os próximos.",
      },
    ],
    trouble: [
      ["O curso não publica com o certificado ligado", "Falta o responsável, ou não há aula obrigatória publicada com duração. Se o curso usa o modelo global, confira se o modelo está preenchido em **Configurações**, na aba **Certificado**. Se todas as obrigatórias forem aulas de prévia, o certificado também é recusado. Ajuste e salve de novo."],
      ["Mudei o modelo e um certificado antigo continua igual", "É o esperado. Cada certificado guarda o responsável e a assinatura do momento da emissão."],
      ["Os alunos concluíram tudo, mas o certificado não sai", "Uma aula obrigatória pode ter sido arquivada. Ela continua na lista exigida, e a emissão fica travada para todos. Restaure o item. Se a aula não deve mais contar, mude o **Estado** dela para **Rascunho** ou desmarque **Obrigatória para o certificado**. Veja [Arquivar, restaurar ou excluir conteúdo](/ajuda/arquivar-conteudo)."],
      ["Sou instrutor e não vejo o envio de assinatura", "A assinatura do modelo e a de cada curso são enviadas por um administrador. Peça a alguém com esse papel."],
    ],
    related: ["criar-curso", "marca-da-plataforma"],
  },
  {
    slug: "anuncio-de-lancamento",
    category: "conteudo",
    title: "Anunciar um lançamento",
    summary: "Avise os alunos de que um curso ou módulo está chegando. Quem pedir para ser avisado recebe a notificação no sino quando o conteúdo for publicado.",
    sections: [
      {
        title: "Criar o anúncio",
        steps: [
          "Abra um curso ou um módulo que esteja em **Rascunho**.",
          "Abra a seção **Anúncio de lançamento**. No curso, ela fica na aba **Curso**. No módulo, abaixo do formulário de edição.",
          "Preencha **Título do anúncio** e **Resumo aprovado para os alunos**.",
          "Se quiser, informe a **Previsão de lançamento (opcional)**.",
          "Marque **Exibir anúncio para alunos elegíveis**.",
          "Clique em **Salvar anúncio**.",
        ],
        warn: "Escreva no anúncio apenas o que os alunos já podem saber. Ele fica visível antes da publicação.",
      },
      {
        title: "O que acontece depois",
        list: [
          "O anúncio de curso aparece em **Lançamento em breve**, na página de cursos, para todos os membros.",
          "O anúncio de módulo aparece em **Próximos módulos**, dentro do curso, e só quando o curso já está publicado e o aluno tem acesso a ele.",
          "Nos dois casos, o aluno vê o botão **Quero ser avisado**.",
          "A previsão é só informativa. Ela não publica nada sozinha.",
          "Quando você mudar o **Estado** para **Publicado**, recebe o aviso no sino quem se inscreveu e tem acesso ao conteúdo publicado.",
        ],
      },
    ],
    trouble: [
      ["A seção do anúncio sumiu", "Ela só existe enquanto o conteúdo está em **Rascunho**. Depois de publicado, não há mais anúncio para editar. Cada curso ou módulo tem um único lançamento, e voltar para **Rascunho** não permite anunciar de novo."],
    ],
    related: ["criar-curso"],
  },
  {
    slug: "arquivar-conteudo",
    category: "conteudo",
    title: "Arquivar, restaurar ou excluir conteúdo",
    summary: "Arquivar tira o conteúdo do ar e guarda tudo, para você poder voltar atrás. Excluir para sempre apaga o item e o que depende dele, sem volta.",
    sections: [
      {
        title: "Antes de arquivar",
        list: [
          "Progresso, histórico e certificados dos alunos são preservados.",
          "Um item arquivado não pode ser editado. Restaure antes de alterar.",
          "Podcasts e encontros ao vivo têm caminho próprio. Veja [Publicar podcasts e masterclasses](/ajuda/administracao-podcasts) e [Agendar encontros ao vivo](/ajuda/administracao-encontros).",
        ],
        warn: "Em curso com certificado, não arquive aula, seção ou módulo que faça parte das aulas obrigatórias. O item continua na lista exigida, e nenhum aluno consegue emitir o certificado enquanto ele estiver arquivado. Para tirar a aula da exigência, mude o **Estado** para **Rascunho** ou desmarque **Obrigatória para o certificado**.",
      },
      {
        title: "Arquivar",
        steps: [
          "Abra o curso, o módulo, a seção, a aula, a pasta ou o material.",
          "Abra a seção **Arquivar registro** e clique em **Arquivar**.",
          "Leia o aviso e clique em **Confirmar arquivamento**. Não é preciso digitar a senha.",
          "Espere a mensagem **Registro arquivado**.",
        ],
      },
      {
        title: "Restaurar",
        steps: [
          "Abra o item arquivado.",
          "Abra **Restaurar registro**, clique em **Restaurar** e depois em **Confirmar restauração**.",
        ],
        note: "O item volta ao estado que tinha antes de ser arquivado, como **Publicado** ou **Rascunho**.",
      },
      {
        title: "Excluir para sempre",
        intro: "Vale para aula, seção, módulo, material e pasta de materiais. O curso não é excluído, só arquivado. Use quando o item não deve mais existir, como uma aula criada por engano.",
        steps: [
          "Abra o item no editor.",
          "No fim do editor, na caixa **Zona de perigo**, clique em **Excluir para sempre**.",
          "Leia o resumo do que será apagado, como aulas, o progresso dos alunos, comentários e avaliações.",
          "Clique em **Excluir para sempre** de novo para confirmar. Não é preciso digitar a senha.",
          "O editor fecha, o item sai da lista e aparece a mensagem **Excluído**.",
        ],
      },
      {
        title: "O que se perde e o que fica",
        list: [
          "A aula leva junto o progresso, os favoritos, as anotações, os comentários e as avaliações dos alunos, a apresentação, o checklist e os pontos de ranking que vieram dela, inclusive os das avaliações.",
          "A seção leva as aulas dela, com tudo o que cada aula leva.",
          "O módulo leva as seções e as aulas dele e o anúncio de lançamento ligado a ele.",
          "O material leva o arquivo e o vínculo com as aulas. A pasta leva as subpastas e os materiais dentro delas.",
          "Os certificados já emitidos ficam e continuam válidos na verificação. O registro da exclusão também fica na auditoria.",
          "Um material que fica sem nenhuma aula volta para **Rascunho**. Antes de publicar de novo, confira a **Regra de acesso** dele em **Materiais**.",
          "Uma aula obrigatória excluída sai da lista exigida para o certificado. Quem concluiu as demais obrigatórias passa a poder emitir, e quem já tem o certificado não ganha outro.",
        ],
        warn: "Não dá para desfazer. Se o item ainda pode servir, arquive em vez de excluir.",
      },
    ],
    trouble: [
      ["Aparece o aviso para usar arquivar ou restaurar com confirmação", "O item está arquivado, e por isso o salvamento comum é recusado. Restaure primeiro."],
      ["Aparece o aviso de muitas solicitações", "Cada pessoa pode arquivar ou restaurar até 30 itens por minuto e excluir até 20. Aguarde um minuto e tente de novo."],
      ["A exclusão avisou que alguns arquivos não foram apagados", "O item já foi excluído e não aparece mais para ninguém. Só alguns arquivos ficaram no armazenamento, ocupando espaço. Avise quem cuida do servidor da instalação para apagá-los."],
      ["Aparece o aviso Registro indisponível ao excluir", "O item já não existe, talvez porque outra pessoa da equipe o excluiu. Feche o editor e confira a lista."],
    ],
    related: ["criar-curso", "certificado-do-curso", "publicar-materiais"],
  },
  {
    slug: "publicar-materiais",
    category: "conteudo",
    module: "materials",
    title: "Publicar materiais para download",
    summary: "PDFs, planilhas compactadas, áudios e outros arquivos ficam em pastas, com a mesma regra de acesso dos cursos.",
    need: [
      "Uma conta de administrador ou instrutor.",
      "O arquivo em PDF, ZIP, TXT, MP3, PNG ou JPG.",
    ],
    sections: [
      {
        title: "Criar uma pasta",
        intro: "A pasta é opcional. Sem ela, o material fica na raiz da biblioteca.",
        steps: [
          "No painel, clique em **Materiais**.",
          "Clique em **Nova pasta**.",
          "Preencha o **Nome da pasta**. Se for uma subpasta, escolha a **Pasta superior**.",
          "Mude o **Estado** para **Publicado** e escolha a **Regra de acesso**.",
          "Clique em **Salvar pasta**.",
        ],
      },
      {
        title: "Cadastrar o material e enviar o arquivo",
        intro: "Arquivo de uma aula só? É mais rápido soltar o arquivo em **Materiais da aula**, no editor da aula, que já cria o material vinculado e publicado. Veja [Criar um curso do zero](/ajuda/criar-curso).",
        steps: [
          "Clique em **Novo material**.",
          "Preencha **Nome** e **Descrição**.",
          "Escolha a **Pasta** e o **Tipo**. Se o arquivo é de uma ou mais aulas, marque cada uma em **Aulas vinculadas**.",
          "Escolha a **Regra de acesso** e deixe o **Estado** em **Rascunho**.",
          "Clique em **Salvar material**.",
          "Em **Enviar arquivo**, arraste o arquivo até a área de envio ou clique em **Selecionar arquivo**. O envio começa assim que você escolhe o arquivo.",
          "Espere a mensagem **Arquivo enviado e associado ao registro** e clique em **Fechar editor**.",
        ],
      },
      {
        title: "Publicar",
        steps: [
          "Na lista **Arquivos**, clique em **Editar material**.",
          "Mude o **Estado** para **Publicado** e clique em **Salvar material**.",
        ],
      },
      {
        title: "Vincular o material a várias aulas",
        intro: "Um material pode ficar em até 200 aulas. Elas aparecem agrupadas por curso e módulo, na ordem do curso.",
        steps: [
          "Na lista **Arquivos**, clique em **Editar material**.",
          "Em **Aulas vinculadas**, marque as aulas que devem mostrar o material e desmarque as que não devem mais.",
          "Para achar uma aula numa lista longa, digite em **Filtrar aulas** parte do nome da aula, do módulo ou do curso.",
          "Confira a contagem de aulas selecionadas logo abaixo do filtro e clique em **Salvar material**.",
        ],
        list: [
          "O filtro só esconde aulas da lista. A aula marcada continua vinculada mesmo quando o filtro a esconde.",
          "Aula arquivada só aparece se já estiver vinculada, com o selo **Arquivado**. Desmarque para tirar o material dela.",
          "Na lista **Arquivos**, o material vinculado mostra em quantas aulas está, como **Em 2 aulas**.",
          "No editor da aula, **Desvincular** tira o material daquela aula. Se ele ficar sem nenhuma aula, volta para **Rascunho**.",
        ],
      },
      {
        title: "Limites de arquivo",
        list: [
          "PDF, PNG, JPG e WebP de até 20 MB. O envio otimiza o arquivo e guarda só a versão otimizada, que precisa ficar com até 5 MB (PDF) ou 500 KB (imagem). A imagem é guardada em WebP, ou em JPEG no Safari.",
          "ZIP, TXT e MP3 de até 500 MB.",
          "A otimização não tem perda visível: a imagem é reduzida só quando passa do necessário e o PDF é comprimido sem perda. A tela mostra quanto o arquivo diminuiu. Um PDF que continue acima de 5 MB depois de otimizado é recusado; nesse caso, exporte de novo com imagens menores.",
          "O envio precisa terminar em até 15 minutos. Em conexão lenta, um arquivo grande não chega a tempo e aparece o aviso de prazo expirado. Nesse caso, reduza o arquivo.",
          "Word, Excel e PowerPoint não são aceitos. Exporte em PDF antes de enviar.",
          "Vídeo não é aceito. Publique o vídeo no Bunny Stream ou no YouTube e use na aula. Veja [Colocar vídeo em uma aula](/ajuda/video-da-aula).",
        ],
      },
      {
        title: "Excluir um material ou uma pasta",
        steps: [
          "Na lista **Arquivos**, clique em **Editar material**. Para uma pasta, clique em **Editar pasta** na lista **Pastas**.",
          "No fim do editor, na caixa **Zona de perigo**, clique em **Excluir para sempre**.",
          "Confira o resumo do que será apagado e clique em **Excluir para sempre** de novo.",
        ],
        list: [
          "Excluir o material apaga o arquivo e tira o material de todas as aulas em que ele estava.",
          "Excluir a pasta apaga as subpastas e todos os materiais dentro delas. O resumo diz quantos desses materiais estão em aulas, porque eles deixam de aparecer nelas.",
          "Quando uma aula é excluída e o material fica sem nenhuma aula, ele volta para **Rascunho**. Antes de publicar de novo, confira a **Regra de acesso**, porque sem aula ele segue só a dele e a das pastas.",
        ],
        warn: "Não dá para desfazer. Para só tirar do ar, use **Arquivar registro**. Veja [Arquivar, restaurar ou excluir conteúdo](/ajuda/arquivar-conteudo).",
      },
      {
        title: "Quando o aluno consegue baixar",
        list: [
          "O material está em **Publicado** e o arquivo foi enviado.",
          "A pasta e as pastas acima dela estão em **Publicado**.",
          "O plano do aluno atende à **Regra de acesso** do material e de cada pasta do caminho.",
          "Se o material estiver vinculado a aulas, o aluno tem acesso a pelo menos uma delas.",
        ],
        warn: "Um material publicado aparece na lista mesmo sem arquivo ou sem o plano certo. Nesses casos, o aluno vê o nome, mas não consegue baixar.",
      },
    ],
    trouble: [
      ["Aparece o aviso para vincular no máximo 200 aulas", "Um material fica em até 200 aulas. Desmarque as aulas que não precisam dele ou cadastre um segundo material para as demais."],
      ["A pasta superior de uma pasta não pode ser trocada", "A pasta superior é definida na criação da pasta e não muda depois. Crie a pasta de novo no lugar certo e mova os materiais para ela."],
      ["Aparece o aviso de prazo do upload expirado", "O envio passou de 15 minutos, e o arquivo não foi associado ao material. Reduza o arquivo e envie de novo."],
    ],
    related: ["criar-curso", "arquivar-conteudo"],
  },
  {
    slug: "avaliacoes",
    category: "conteudo",
    title: "Acompanhar as avaliações dos alunos",
    summary: "Os alunos dão de 1 a 5 estrelas a cursos, aulas e encontros, com um comentário opcional. O painel reúne as notas e deixa o administrador escolher depoimentos.",
    sections: [
      {
        title: "Abrir o painel de avaliações",
        intro: "Administradores e instrutores veem esta tela. Só as avaliações de alunos entram, porque a equipe não avalia, e as de um aluno suspenso saem enquanto durar a suspensão.",
        steps: [
          "No painel, clique em **Avaliações**, no grupo **Conteúdo** do menu.",
          "Em **Tipo**, escolha **Cursos**, **Aulas** ou **Encontros**, ou deixe **Todos os tipos**.",
          "Em **Curso**, escolha um curso para ver as notas dele e das aulas dele. Encontros não pertencem a um curso, por isso o campo fica bloqueado quando o tipo é **Encontros**.",
          "Clique no botão de período, que começa em **Todo o período**, e escolha um atalho. Para um intervalo próprio, escolha **Personalizado**, informe as datas e clique em **Aplicar**.",
        ],
        note: "O período segue o horário de Brasília e usa a data da última edição da avaliação. Quando o aluno muda a nota ou o comentário, a avaliação passa a contar na data nova, e é essa data que aparece nela.",
      },
      {
        title: "Ler os números",
        list: [
          "**Média** mostra a nota média dos filtros escolhidos, com uma casa decimal. Sem avaliações, aparece **Sem nota**.",
          "**Avaliações** conta quantas notas entraram na conta.",
          "**Distribuição** mostra quantas avaliações tiveram cada número de estrelas.",
          "Em **Notas e comentários**, cada avaliação traz o nome do aluno, a data, o item avaliado, as estrelas e o comentário, quando houver.",
        ],
      },
      {
        title: "Escolher depoimentos para a página do curso",
        intro: "Só administradores escolhem depoimentos, e só entre comentários de curso. No formulário de avaliação do curso, o aluno lê que o comentário pode aparecer como depoimento, com o primeiro nome e a inicial do sobrenome. Com o [portal público](/ajuda/portal-publico) ligado, a página do curso fica aberta ao público, os depoimentos marcados, inclusive os de antes, aparecem para qualquer visitante e o aviso do formulário passa a dizer isso.",
        steps: [
          "Em **Tipo**, escolha **Cursos**.",
          "Na avaliação escolhida, ligue **Mostrar como depoimento**.",
          "Para tirar o depoimento do ar, desligue o mesmo interruptor.",
        ],
        note: "A página do curso mostra até seis depoimentos. Instrutores veem o selo **Depoimento na página do curso** nas avaliações marcadas.",
        warn: "Se o aluno mudar o comentário, o depoimento sai do ar até um administrador ligar de novo. Cada marcação e cada retirada ficam na auditoria.",
      },
    ],
    trouble: [
      ["O interruptor não aparece numa avaliação", "Ele só aparece para administradores, em avaliações de curso com comentário. Avaliação só com estrelas, de aula ou de encontro não vira depoimento."],
      ["Aparece O comentário mudou. Confira o texto novo.", "O aluno editou a avaliação depois que você abriu a tela, e nada foi publicado. A lista já mostra o texto novo. Leia e ligue **Mostrar como depoimento** de novo se quiser publicá-lo."],
      ["A conta da equipe não consegue avaliar", "Só alunos avaliam. Assim a média mostra a opinião de quem estuda."],
    ],
    related: ["criar-curso", "administracao-encontros", "privacidade-e-auditoria", "portal-publico"],
  },
  {
    slug: "administracao-podcasts",
    category: "conteudo",
    module: "podcasts",
    title: "Publicar podcasts e masterclasses",
    summary: "Os episódios usam vídeos do YouTube, divididos em capítulos para o aluno ir direto ao que interessa.",
    need: [
      "Uma conta de administrador.",
      "O vídeo já publicado no YouTube.",
    ],
    sections: [
      {
        title: "Cadastrar um episódio",
        intro: "Todo membro vê os episódios publicados. Podcasts não têm regra de plano.",
        steps: [
          "No painel, clique em **Podcasts**.",
          "Clique em **Novo episódio**.",
          "Cole o link do vídeo em **URL do vídeo no YouTube**.",
          "Escolha o **Tipo**, **Podcast** ou **Masterclass**.",
          "Preencha **Título**, **Descrição** e **Data do episódio**.",
          "Se o episódio também está no Spotify, cole o link em **Link do episódio no Spotify (opcional)**.",
          "Em **Estado**, escolha **Publicado** para exibir no acervo, ou **Rascunho** para guardar.",
          "Clique em **Salvar episódio**.",
        ],
      },
      {
        title: "Dividir em capítulos",
        intro: "No campo **Capítulos**, escreva um capítulo por linha, com o horário seguido do título, em ordem crescente. Os exemplos abaixo mostram o formato.",
        list: [
          "`00:00 Abertura`",
          "`09:00 Como começar`",
          "`27:30 Perguntas do público`",
        ],
        note: "Em episódios com mais de uma hora, use três partes no horário, como em `01:05:00`. Cabem até 40 capítulos.",
      },
      {
        title: "Colocar em destaque",
        steps: [
          "Na lista, clique em **Editar** no episódio.",
          "Com o **Estado** em **Publicado**, marque **Exibir em destaque, substituindo o destaque atual**.",
          "Clique em **Salvar episódio**. Só um episódio fica em destaque por vez.",
        ],
      },
      {
        title: "Tirar um episódio do ar",
        steps: [
          "Abra o episódio e clique em **Arquivar**.",
          "Confirme. Ele sai do acervo, e o histórico é mantido.",
          "Para voltar, clique em **Restaurar**. O episódio retorna como rascunho.",
        ],
      },
    ],
    trouble: [
      ["A URL é recusada", "Use o link comum do vídeo, como os que começam com `https://youtu.be/` ou `https://www.youtube.com/watch`. Links de incorporação, os que têm `/embed/`, não são aceitos."],
      ["Aparece que o vídeo já está cadastrado", "Cada vídeo só entra uma vez. Procure o episódio existente no campo **Buscar…**, no topo da lista, e pressione Enter."],
      ["Um capítulo é recusado", "Confira o formato do horário e se as linhas estão em ordem crescente."],
    ],
    related: ["administracao-encontros", "modulos"],
  },
  {
    slug: "administracao-prateleira",
    category: "conteudo",
    title: "Montar a Prateleira",
    summary: "Cadastre as ferramentas que você indica, organize as categorias, escolha a ordem e dê nome à página.",
    need: [
      "Uma conta de administrador.",
      "Para os alunos verem a página, ligue **Prateleira** em **Configurações** > **Módulos**.",
    ],
    sections: [
      {
        title: "Dar nome e frase",
        intro: "O painel abre em **Conteúdo**, no item **Prateleira**. Se a página já tiver outro nome, o menu mostra esse nome.",
        steps: [
          "Em **Nome e apresentação**, escreva o **Nome**, com até 40 caracteres. Ele aparece no menu, no título da página, no Google e na imagem de compartilhamento.",
          "Se quiser, escreva a **Frase de apresentação**, com até 200 caracteres. Ela aparece no topo da página.",
          "Clique em **Salvar nome e frase** e espere a mensagem **Nome e frase salvos**. O menu troca de nome na hora.",
        ],
        note: "O endereço continua `/prateleira`, com qualquer nome.",
      },
      {
        title: "Cadastrar um item",
        steps: [
          "Clique em **Novo item**.",
          "Preencha **Nome**, **Link** e **Descrição de uma linha**. O link começa com `https://`.",
          "Escolha o **Tipo** e, se quiser, a **Categoria**.",
          "Em **Para que serve**, escreva até três usos, um em cada campo.",
          "Se o item substitui uma ferramenta conhecida, escreva o nome dela em **Alternativa a**.",
          "Em **Como começar**, escreva os primeiros passos ou os comandos. As quebras de linha aparecem como estão, em fonte monoespaçada.",
          "Escolha o **Nível** e o **Custo** e escreva os **Requisitos** separados por vírgula, até 6.",
          "Marque **Testado por mim** se você já usou o item, e **Comece por estas** para pôr o item na seção do topo da página.",
          "Deixe o **Estado** em **Rascunho** para guardar sem mostrar, ou escolha **Publicado**.",
          "Clique em **Salvar item** e espere a mensagem **Item cadastrado**.",
        ],
        note: "Quando o link é de um repositório do GitHub, como `https://github.com/dono/repositorio`, o item ganha a imagem do repositório, o número de estrelas e a data da última atualização. Os números chegam depois que alguém abre a página e se atualizam no máximo uma vez por dia. Com o link de outro site, o item ganha a imagem de compartilhamento desse site, a que costuma aparecer quando o link é enviado no WhatsApp. A plataforma guarda uma cópia, confere a imagem uma vez por dia e a tira na hora em que você troca o link.",
      },
      {
        title: "Organizar as categorias",
        intro: "As categorias viram o filtro da página, em ordem alfabética. Para os alunos, só aparece a categoria que tem item publicado.",
        steps: [
          "Em **Categorias**, escreva o nome em **Nova categoria** e clique em **Adicionar categoria**.",
          "Para trocar o nome, clique em **Renomear**, escreva o novo nome em **Nome da categoria** e clique em **Salvar categoria**.",
          "Para excluir, clique em **Excluir** e confirme. O botão só aparece na categoria sem itens.",
        ],
        note: "Cabem até 50 categorias, com até 40 caracteres cada e sem nomes repetidos.",
      },
      {
        title: "Mudar a ordem",
        steps: [
          "Em **Itens**, clique em **Reordenar**.",
          "Arraste o item pela alça até o novo lugar, ou use **Subir** e **Descer**.",
          "A nova ordem é salva na hora e vale para a página.",
        ],
        note: "Em tela de toque, como no celular, a alça fica escondida. Use **Subir** e **Descer**.",
      },
      {
        title: "Rascunho e publicação",
        list: [
          "Item em **Rascunho** fica só no painel. Para mostrar na página, clique em **Editar**, mude o **Estado** para **Publicado** e clique em **Salvar item**.",
          "Para tirar um item da página sem perder o cadastro, volte o **Estado** para **Rascunho**.",
          "Para apagar, abra o item, clique em **Excluir item** e confirme. A exclusão não pode ser desfeita.",
          "Cabem até 200 itens.",
        ],
      },
      {
        title: "Quem vê a página",
        list: [
          "Os membros veem a página em `/app/prateleira`, pelo menu, com o nome que você deu.",
          "Com o [portal público](/ajuda/portal-publico) ligado, os visitantes veem a página em `/prateleira`. Ela entra no sitemap e ganha imagem de compartilhamento.",
          "Com a Prateleira ligada em **Módulos**, o botão **Ver a página** abre a página como o membro vê. Desligada, só o painel fica disponível, para você preparar tudo antes de ligar.",
        ],
      },
    ],
    trouble: [
      ["As estrelas não atualizam", "A consulta ao GitHub roda no servidor no máximo uma vez por dia por item. Se o GitHub recusar, a página mantém o último número e tenta de novo depois. Quem cuida do servidor pode configurar um token do GitHub para aumentar o limite."],
      ["Um item de outro site ficou sem imagem", "A imagem aparece depois que alguém abre a página. Ela só vem quando o site tem imagem de compartilhamento em PNG, JPG, WebP ou GIF sem animação de até 1 MB e até 4096 pixels de cada lado, e quando o endereço é público, com `https://`. Se o site não responder, a plataforma tenta de novo em uma hora; sem imagem, confere de novo no dia seguinte."],
      ["Não consigo excluir uma categoria", "Mude os itens dela para outra categoria ou para Sem categoria e exclua de novo."],
    ],
    related: ["modulos", "portal-publico"],
  },
  {
    slug: "administracao-encontros",
    category: "conteudo",
    module: "live_events",
    title: "Agendar encontros ao vivo",
    summary: "Marque a data, informe o link da sala e escolha quem pode participar. Depois, publique a gravação no mesmo lugar.",
    need: [
      "Uma conta de administrador.",
      "O link da sala no Zoom ou no Google Meet.",
    ],
    sections: [
      {
        title: "Agendar",
        steps: [
          "No painel, clique em **Encontros ao vivo**.",
          "Clique em **Novo encontro**.",
          "Preencha **Título** e **Convidado**.",
          "Informe a **Data e hora (horário de Brasília)** e a **Duração em minutos**.",
          "Cole o **Link da sala**. Ele precisa ser do Zoom ou do Google Meet, porque outros serviços são recusados.",
          "Em **Quem pode acessar**, escolha entre **Planos selecionados**, **Membros com assinatura ativa** e **Todos os membros**. Na primeira opção, marque os planos em **Planos com acesso**.",
          "Em **Situação**, escolha **Publicado**.",
          "Clique em **Salvar encontro**.",
        ],
      },
      {
        title: "Ver quem confirmou",
        steps: [
          "No cartão do encontro, clique em **Ver presenças**. A janela lista quem confirmou e quando.",
        ],
      },
      {
        title: "Publicar a gravação",
        intro: "A gravação aparece para os alunos só depois do horário de término do encontro.",
        steps: [
          "Depois do encontro, clique em **Editar**.",
          "Cole o endereço em **Link da gravação**. Ele precisa começar com `https://`.",
          "Clique em **Salvar encontro**.",
        ],
      },
      {
        title: "Cancelar ou esconder",
        steps: [
          "Clique em **Editar**.",
          "Mude a **Situação** para **Arquivado** ou **Rascunho** e clique em **Salvar encontro**.",
        ],
        warn: "Quem já recebeu o link da sala continua conseguindo abrir pelo Zoom ou pelo Meet. Para encerrar de vez, troque o link na própria sala.",
      },
    ],
    trouble: [
      ["Aparece o aviso para conferir os campos e os links", "Um dos links está fora do padrão. O link da sala precisa começar com `https://` e ser do Zoom ou do Google Meet. No Zoom, use o link de participação, que tem `/j/` ou `/my/`. O link da gravação também precisa começar com `https://`."],
      ["Aparece o aviso para selecionar um plano", "Com **Planos selecionados**, é preciso marcar ao menos um. Se não houver planos, crie um ou escolha outro tipo de acesso."],
    ],
    related: ["administracao-podcasts", "planos"],
  },
  {
    slug: "membros",
    category: "membros-e-vendas",
    title: "Encontrar membros e alterar acessos",
    summary: "A lista mostra quem tem conta, em qual plano e em que situação. Na ficha de cada pessoa você libera, suspende ou muda o papel.",
    sections: [
      {
        title: "Encontrar alguém",
        steps: [
          "No painel, clique em **Membros**.",
          "Digite nome, empresa ou e-mail em **Buscar por nome, empresa ou e-mail** e pressione Enter.",
          "Refine com os filtros **Papel**, **Plano vigente** e **Situação**.",
          "Clique em **Abrir ficha** na linha da pessoa.",
        ],
      },
      {
        title: "O que a ficha mostra",
        list: [
          "**Perfil e acesso**, com e-mail, empresa, papel e situação.",
          "**Plano e vigência**, com o histórico de concessões. Concessão é cada período de acesso dado à pessoa, por compra ou por cortesia.",
          "**Aprendizado**, com o progresso em cada curso.",
          "**Pedidos** e **Chamados** da pessoa.",
        ],
      },
      {
        title: "Dar um plano como cortesia",
        intro: "Cortesia não é pagamento. Ela libera o acesso, fica registrada na auditoria e não entra na receita.",
        steps: [
          "Na ficha, vá até **Alterar acesso**.",
          "Em **Plano a conceder como cortesia**, escolha o plano.",
          "Informe a **Validade da cortesia**, com data e hora no futuro.",
          "Escreva o **Motivo obrigatório**.",
          "Clique em **Revisar alteração** e confira o resumo.",
          "Clique em **Autorizar alteração crítica**, digite a **Senha atual** e clique em **Confirmar e executar**.",
        ],
        warn: "Qualquer alteração feita em **Alterar acesso**, inclusive suspender e revogar, encerra as sessões da pessoa. Ela precisa entrar de novo.",
      },
      {
        title: "Suspender ou reativar",
        steps: [
          "Em **Alterar acesso**, marque **Suspender acesso**. Para reativar, desmarque.",
          "Escreva o motivo e siga a mesma confirmação com a senha.",
        ],
      },
      {
        title: "Retirar um acesso",
        steps: [
          "Marque **Revogar concessões atuais**.",
          "Escreva o motivo e confirme com a senha.",
        ],
        warn: "A revogação atinge todas as concessões da pessoa, inclusive as pagas, e não tem botão de desfazer. Para devolver o acesso, é preciso conceder de novo.",
      },
      {
        title: "Como novos membros chegam",
        intro: "A plataforma não tem cadastro manual de aluno. As contas nascem de dois jeitos.",
        list: [
          "Pelo cadastro na tela de entrada, que fica aberto quando os [documentos legais](/ajuda/documentos-legais) estão publicados.",
          "Pela compra de um plano. Depois que o provedor confirma o pagamento, o acesso é ligado à conta que usa o e-mail do comprador. Se essa conta ainda não existe, a plataforma dispara um convite para esse e-mail. A chegada depende do serviço de e-mail configurado na instalação.",
        ],
      },
    ],
    trouble: [
      ["Aparece Membro sem nome", "A pessoa ainda não completou o perfil. O código ao lado identifica a conta."],
      ["A alteração pede a senha toda vez", "É intencional. Cada autorização vale para uma ação e por poucos minutos."],
      ["Aparece Plano indisponível", "O plano escolhido está inativo. Reative o plano em **Planos** ou escolha outro."],
      ["O aluno esqueceu a senha", "Ele mesmo recupera em **Esqueci minha senha**, na tela de entrada. A equipe não redefine senhas."],
    ],
    related: ["equipe-e-papeis", "planos", "pedidos"],
  },
  {
    slug: "planos",
    category: "membros-e-vendas",
    title: "Criar e ajustar planos de assinatura",
    summary: "O plano define o preço, o tempo de acesso e o que o aluno leva. É ele que libera cursos, materiais e encontros restritos.",
    sections: [
      {
        title: "Criar um plano",
        steps: [
          "No painel, clique em **Planos**.",
          "Clique em **Criar plano**.",
          {
            text: "Preencha o **Nome**, como os alunos vão ver.",
            note: "O **Endereço (slug)**, que é o trecho que identifica o plano no link de venda, é montado sozinho a partir do nome, como em `plano-anual`. Só mexa se quiser outro endereço. O campo aceita letras minúsculas, números e hífens e corrige na hora o que você digitar ou colar. Depois que o plano é salvo, trocar o nome não muda o endereço.",
          },
          "Informe o **Preço em reais** e os **Meses de acesso**.",
          "Escreva os **Benefícios, um por linha**.",
          {
            text: "Marque **Parcelamento sem juros no cartão** só se a sua conta do Asaas não repassa juros do parcelamento ao aluno.",
            note: "Com a marcação, o cartão do plano diz, por exemplo, **12x de R$ 49,00 sem juros**. Sem ela, diz **em até 12x de R$ 49,00 no cartão** e avisa que o valor final da parcela é confirmado no pagamento. A marcação muda só o texto. Quem decide os juros é a configuração da conta do Asaas.",
          },
          {
            text: "Deixe **Mostrar na lista de planos** marcado para o plano aparecer junto dos planos da assinatura. Desmarque para vender um curso avulso sem misturá-lo a eles.",
            note: "Fora da lista, o plano sai da aba **Assinatura** do aluno e do checkout aberto sem plano escolhido. Ele continua à venda pelo link dele e pelo botão **Comprar** do curso ou do módulo que ele libera. Na lista de **Planos**, ele aparece com o selo **Fora da lista**. Fora da lista não esconde o plano de quem tem o link, então não use o recurso para um preço exclusivo.",
          },
          "Mantenha **Plano ativo** marcado e clique em **Salvar plano**.",
        ],
      },
      {
        title: "Vender um curso avulso",
        intro: "Um curso avulso é um plano com o nome e o preço do curso, ligado só a ele pela regra de acesso.",
        steps: [
          "Crie um plano com o nome do curso, o **Preço em reais** e os **Meses de acesso**.",
          "Desmarque **Mostrar na lista de planos**, para o plano não aparecer entre os planos da assinatura, e clique em **Salvar plano**.",
          "Em **Cursos e aulas**, abra o curso e escolha **Planos selecionados** em **Regra de acesso**.",
          "Em **Planos permitidos quando restrito**, marque o plano do curso. Marque também os planos de assinatura que continuam liberando o curso.",
          "Clique em **Salvar curso**.",
        ],
        list: [
          "O aluno que abre o curso sem acesso vê o plano com a parcela, o valor à vista e o botão **Comprar este curso**, que leva direto ao pagamento.",
          "Se mais de um plano libera o curso, cada um aparece com o botão **Comprar**, do mais barato ao mais caro.",
          "Plano inativo ou com preço zero não aparece para compra. Quem já tem acesso e a equipe não veem os botões.",
          "Para vender só um módulo, faça o mesmo na regra de acesso do módulo. O botão vira **Comprar este módulo**.",
        ],
      },
      {
        title: "Onde o plano aparece",
        list: [
          "Na aba **Assinatura** das configurações do aluno, em um cartão com a parcela de 12 vezes em destaque, o valor à vista e o botão **Assinar**, quando **Mostrar na lista de planos** está marcado.",
          "Na página do curso ou do módulo que ele libera, para o aluno que ainda não tem acesso, com o botão **Comprar**. Vale também para o plano fora da lista.",
          "No checkout, que é a página de pagamento. O link é o endereço da sua plataforma seguido de `/checkout?plano=` e do endereço do plano, como em `https://membros.seudominio.com.br/checkout?plano=plano-anual`. É esse link que você divulga.",
          "Nas regras de acesso de cursos, materiais, espaços da comunidade e encontros.",
        ],
        warn: "Para vender de verdade, a plataforma também precisa da [integração com o Asaas](/ajuda/integracao-asaas) ativa, da [proteção do checkout com o Turnstile](/ajuda/integracao-turnstile) configurada e dos [documentos legais](/ajuda/documentos-legais) publicados. O plano precisa ter preço maior que zero.",
      },
      {
        title: "Pausar um plano",
        intro: "Planos não são excluídos. Um plano inativo deixa de aparecer para assinatura, no checkout e nos cursos que ele libera. Quem já assinou continua com o acesso até o fim da vigência.",
        steps: [
          "Clique em **Editar plano**.",
          "Desmarque **Plano ativo** e clique em **Salvar plano**.",
        ],
        warn: "O plano inativo também some da lista **Planos permitidos quando restrito**. Se você salvar de novo um curso, módulo, pasta, material ou espaço que dependia dele, o plano sai da regra e os assinantes perdem esse acesso. Reative o plano antes de editar esse conteúdo.",
      },
    ],
    trouble: [
      ["Aparece o aviso de que já existe um registro com esses dados", "O **Endereço (slug)** já está em uso por outro plano. Escreva outro no campo e salve de novo."],
    ],
    related: ["integracao-asaas", "pedidos", "membros"],
  },
  {
    slug: "pedidos",
    category: "membros-e-vendas",
    title: "Consultar pedidos e exportar listas",
    summary: "Cada compra vira um pedido, com a situação confirmada pelo provedor de pagamento. Daqui também saem as planilhas de membros e de vendas.",
    sections: [
      {
        title: "Consultar",
        steps: [
          "No painel, clique em **Pedidos**.",
          "Escolha uma situação, como **Pago** ou **Aguardando pagamento**.",
          "Para achar um pedido específico, digite o código ou o valor em reais, como `49,90`, em **Buscar por ID ou valor em reais** e pressione Enter.",
          "Clique em **Detalhes** para ver o histórico.",
        ],
        note: "A busca procura em todas as situações de uma vez. Ao buscar, o filtro de situação é limpo, e o contrário também vale.",
      },
      {
        title: "Ler as situações",
        list: [
          "**Pago** é o pedido com pagamento confirmado pelo provedor.",
          "**Aguardando pagamento** é o pedido que o comprador ainda não concluiu.",
          "**Estornado** teve o valor devolvido.",
          "**Chargeback** foi contestado no cartão.",
          "**Expirado** e **Cancelado** são compras que não se concluíram.",
        ],
      },
      {
        title: "O que há nos detalhes",
        list: [
          "Valor, método de pagamento e o identificador do pedido.",
          "**Concessão registrada** mostra se o acesso já foi liberado.",
          "**Abrir ficha do membro** leva à conta do comprador.",
        ],
      },
      {
        title: "Estorno e nota fiscal",
        intro: "A tela de pedidos é só de consulta. Ela não faz estorno nem emite nota fiscal. Essas operações ficam com o provedor de pagamento. Quando o provedor avisa a plataforma de um estorno ou de uma contestação, o pedido muda de situação e o acesso daquele pedido é retirado.",
      },
      {
        title: "Exportar para planilha",
        steps: [
          "Em **Membros** ou em **Pedidos**, ajuste a busca e os filtros.",
          "Clique em **Exportar resultado completo em CSV**. CSV é um formato de arquivo que os programas de planilha abrem.",
          "Abra o arquivo no seu programa de planilha.",
        ],
        list: [
          "A exportação leva todas as páginas do resultado, até 5.000 registros.",
          "O arquivo de membros traz nome, papel e situação. Ele não traz e-mail nem plano.",
          "O arquivo de pedidos traz código, valor, método, situação e data.",
        ],
      },
    ],
    trouble: [
      ["O pedido está pago, mas o acesso não foi liberado", "O acesso é ligado à conta que usa o e-mail da compra. Peça ao comprador para entrar ou criar a conta com esse mesmo e-mail e confirmar o endereço."],
      ["O botão de exportar está desativado", "Não há resultado para exportar, ou a lista passa de 5.000 registros. Refine os filtros."],
      ["A exportação falhou no meio", "Nenhum arquivo parcial é gerado. Tente de novo. Se a lista mudou durante a exportação, o sistema pede uma nova tentativa."],
    ],
    related: ["planos", "membros", "dashboard-e-analytics"],
  },
  {
    slug: "moderar-comunidade",
    category: "moderacao-e-atendimento",
    module: "community",
    title: "Moderar publicações, respostas e denúncias",
    summary: "Nada aparece para os membros sem passar pela equipe. A fila mostra o que espera decisão.",
    sections: [
      {
        title: "Aprovar ou recusar publicações",
        steps: [
          "No painel, clique em **Comunidade**. A aba **Publicações** abre com o filtro **Pendentes**.",
          "Leia o conteúdo. Clique no título para ver a publicação inteira.",
          "Clique em **Aprovar** para liberar. A aprovação vale na hora.",
          "Para recusar, clique em **Rejeitar**, escreva o **Motivo da decisão** e clique em **Rejeitar** de novo, na janela.",
        ],
      },
      {
        title: "As quatro decisões",
        intro: "**Rejeitar**, **Ocultar** e **Remover** pedem o motivo. Toda decisão fica na auditoria, e **Aprovar** continua disponível se você mudar de ideia.",
        list: [
          "**Aprovar** publica para todos.",
          "**Rejeitar** devolve ao autor como não aprovado.",
          "**Ocultar** tira do ar um conteúdo já publicado.",
          "**Remover** retira o conteúdo da comunidade.",
        ],
      },
      {
        title: "Moderar respostas",
        steps: [
          "Abra a aba **Respostas**.",
          "Use os mesmos botões em cada resposta. **Abrir publicação** mostra o contexto.",
        ],
      },
      {
        title: "Tratar denúncias",
        steps: [
          "Abra a aba **Denúncias**. As pendentes aparecem primeiro.",
          "Leia o motivo e clique em **Abrir publicação** para ver o conteúdo. O nome de quem denunciou aparece só para administradores.",
          "Se for o caso, modere o conteúdo com **Ocultar** ou **Remover**.",
          "Escolha o **Resultado**, **Tratada** ou **Improcedente**, escreva o **Motivo** e clique em **Concluir análise**.",
        ],
        warn: "Moderar o conteúdo e concluir a denúncia são duas ações separadas. Faça as duas. Depois de concluída, a denúncia não reabre.",
      },
      {
        title: "Organizar os espaços",
        steps: [
          "Abra a aba **Espaços** e clique em **Criar espaço**.",
          "Preencha **Nome** e **Descrição**.",
          "Mude o **Estado** para **Publicado** e escolha a **Regra de acesso**.",
          "Clique em **Salvar espaço**.",
          "Use **Subir** e **Descer** para mudar a ordem em que os espaços aparecem.",
        ],
      },
    ],
    trouble: [
      ["A fila diz que não há registros", "Não há nada pendente. Troque o filtro para **Todas** se quiser rever decisões antigas."],
    ],
    related: ["comentarios-de-aula", "privacidade-e-auditoria"],
  },
  {
    slug: "comentarios-de-aula",
    category: "moderacao-e-atendimento",
    title: "Moderar comentários de aula",
    summary: "Os comentários das aulas também passam por aprovação. A fila reúne os pendentes de todos os cursos.",
    sections: [
      {
        title: "Revisar a fila",
        intro: "A fila **Pendentes** inclui os cursos pagos, mesmo que a sua conta não tenha acesso a eles.",
        steps: [
          "No painel, clique em **Comentários de aula**.",
          "Leia cada comentário em **Pendentes**, com o curso e a aula de origem.",
          "Clique em **Aprovar** para publicar. O aluno recebe um aviso no sino.",
          "Para recusar, clique em **Rejeitar**, escreva o **Motivo** e clique em **Rejeitar comentário**.",
        ],
        warn: "A decisão é definitiva. Um comentário revisado não volta para a fila.",
      },
      {
        title: "Revisar por curso",
        intro: "Neste caminho, o moderador só vê as aulas a que a conta dele tem acesso. Administradores veem todas.",
        steps: [
          "Clique em **Navegar por curso**.",
          "Escolha o curso e depois a aula.",
          "Em **Moderação de comentários**, escolha a **Decisão**, escreva o **Motivo** e clique em **Registrar decisão**.",
        ],
      },
    ],
    related: ["moderar-comunidade"],
  },
  {
    slug: "atender-chamados",
    category: "moderacao-e-atendimento",
    module: "support",
    title: "Atender chamados de suporte",
    summary: "A fila reúne as conversas com os alunos. Você responde, anexa arquivos e define em que pé o chamado fica.",
    sections: [
      {
        title: "Responder",
        steps: [
          "No painel, clique em **Suporte**.",
          "Escolha um chamado na fila. Para achar mais rápido, digite em **Buscar por assunto** e clique em **Buscar**, ou use o filtro **Prioridade** e as abas de situação.",
          "Leia a conversa e os anexos.",
          "Escreva em **Sua resposta**.",
          "Em **Estado após a resposta**, escolha como o chamado deve ficar. O campo já vem com o estado atual. Se você não trocar, o chamado continua como estava.",
          "Clique em **Enviar resposta**.",
        ],
        warn: "Nunca peça senha, número de cartão ou documento pelo chamado.",
      },
      {
        title: "Escolher o estado certo",
        intro: "O estado só muda junto com uma resposta. Quando o aluno responde, o chamado volta para **Aberto** sozinho.",
        list: [
          "**Em andamento** quando você ainda está investigando.",
          "**Aguardando aluno** quando precisa de uma informação da pessoa.",
          "**Resolvido** quando o problema foi encerrado.",
          "**Aberto** quando o chamado deve voltar para a fila.",
        ],
      },
      {
        title: "Enviar um arquivo",
        steps: [
          "Na conversa, vá até **Anexar arquivo à conversa**.",
          "Arraste o arquivo até a área de envio ou clique em **Selecionar arquivo**. O envio começa assim que você escolhe o arquivo.",
        ],
        list: [
          "PDF, PNG, JPG ou WebP de até 20 MB. Depois de otimizado, o arquivo precisa ficar com até 5 MB (PDF) ou 500 KB (imagem).",
          "ZIP, TXT e MP3 de até 20 MB. Vídeo não é aceito.",
        ],
      },
      {
        title: "Acompanhar a fila",
        list: [
          "**Em aberto** soma tudo o que ainda não foi resolvido.",
          "**Aguardando o membro** mostra o que depende do aluno.",
          "**Média da primeira resposta** conta quanto tempo a equipe leva para responder pela primeira vez.",
          "**Prioridade** é escolhida pelo aluno ao abrir o chamado e serve como filtro.",
        ],
      },
    ],
    related: ["administracao-feedback", "membros"],
  },
  {
    slug: "administracao-feedback",
    category: "moderacao-e-atendimento",
    module: "feedback",
    title: "Fazer a triagem dos feedbacks",
    summary: "Sugestões e relatos de problema chegam em um quadro, e você marca o andamento de cada um.",
    sections: [
      {
        title: "Ler os feedbacks",
        steps: [
          "No painel, clique em **Feedbacks dos alunos**.",
          "Filtre por **Tipo**, como **Sugestão** ou **Bug/Problema**, ou pelas abas de situação.",
          "Clique em um cartão para abrir o relato completo.",
          "Se houver imagem, clique em **Ver print**.",
        ],
      },
      {
        title: "Atualizar a situação",
        steps: [
          "No detalhe, escolha a nova situação.",
          "Clique em **Salvar situação**.",
        ],
      },
      {
        title: "As quatro situações",
        list: [
          "**Novo** acabou de chegar.",
          "**Em análise** está sendo avaliado.",
          "**Planejado** entrou na fila do que será feito.",
          "**Feito** foi resolvido ou entregue.",
        ],
        note: "O detalhe mostra a página de onde o aluno enviou e o navegador usado. Isso ajuda a reproduzir um problema.",
      },
    ],
    trouble: [
      ["Aparece o aviso de que a situação mudou", "Outra pessoa da equipe atualizou o mesmo feedback. Reabra o detalhe e salve de novo."],
    ],
    related: ["atender-chamados"],
  },
  {
    slug: "marca-da-plataforma",
    category: "configuracoes",
    title: "Colocar o seu nome, a sua logo e o seu ícone",
    summary: "A plataforma veste a sua marca no menu, nas telas de entrada, no checkout, nos certificados e nos links compartilhados do portal público.",
    need: [
      "Uma conta de administrador.",
      "A logo em SVG, PNG ou WebP, de até 500 KB. Prefira fundo transparente.",
      "Um ícone quadrado em SVG ou PNG.",
    ],
    sections: [
      {
        title: "Trocar o nome",
        steps: [
          "No painel, clique em **Configurações** e abra a aba **Plataforma e marca**.",
          "Em **Identidade da plataforma**, edite o **Nome da instalação**, com até 80 caracteres.",
          "Clique em **Salvar nome**.",
        ],
      },
      {
        title: "Enviar a logo",
        steps: [
          "Em **Logo da plataforma**, no cartão **Logo colorida**, arraste o arquivo até a área de envio ou clique em **Selecionar arquivo**.",
          "Confira em **Prévia da identidade** como a logo fica no menu, nas telas públicas, no painel e no certificado, nos dois temas.",
          "Clique em **Salvar logo colorida**.",
          "Repita no cartão **Logo branca**, que aparece no tema escuro.",
        ],
        list: [
          "São aceitos SVG, PNG e WebP de até 500 KB.",
          "PNG e WebP precisam de pelo menos 240 × 60 px e de no máximo 4096 px de cada lado.",
          "Na [imagem de compartilhamento](/ajuda/portal-publico) do portal público, a logo branca entra em SVG ou em PNG de até 2048 × 512 px, ou outra medida com a mesma área. Fora disso, a imagem mostra o nome da instalação.",
          "Em SVG, converta os textos em curvas no programa de desenho antes de enviar. A plataforma limpa o arquivo e recorta as margens vazias.",
        ],
        note: "Sem a logo branca, a colorida aparece nos dois temas. Em arquivos SVG, a prévia avisa quando a proporção é extrema e, na logo branca e no ícone, quando falta contraste no escuro. Em PNG e WebP não há aviso, então confira a prévia com atenção.",
      },
      {
        title: "Enviar o ícone",
        intro: "O ícone aparece na aba do navegador e no atalho da tela inicial do celular.",
        steps: [
          "Em **Ícone da plataforma**, arraste o arquivo até a área de envio ou clique em **Selecionar arquivo**. Use um SVG ou um PNG quadrado de pelo menos 180 × 180 px.",
          "Clique em **Salvar ícone**.",
        ],
      },
      {
        title: "Escolher a cor da marca",
        intro: "A cor da marca é o fundo da imagem que aparece ao compartilhar o link do catálogo ou de um curso do [portal público](/ajuda/portal-publico), com a logo branca e os textos em branco por cima. Ela também desenha os planos de fundo coloridos da [tela de acesso](/ajuda/tela-de-acesso).",
        steps: [
          "Em **Cor da marca**, clique numa das amostras ou digite o **Código da cor** no formato `#RRGGBB`, como `#1d4ed8`. Se preferir, use **Escolher no seletor**.",
          "Confira a prévia e o contraste do texto branco, que aparece logo abaixo.",
          "Clique em **Salvar cor** e espere a mensagem **Cor da marca salva**.",
        ],
        note: "O texto branco precisa de contraste de pelo menos 4,5:1 sobre a cor, por isso tons claros, como amarelo ou cinza-claro, são recusados. A cor padrão é o preto.",
      },
      {
        title: "Voltar ao padrão",
        intro: "Clique no botão de remover do cartão da imagem, como **Remover logo colorida**. A plataforma volta a mostrar o nome da instalação ou a marca do Icarus.",
      },
    ],
    trouble: [
      ["O arquivo foi recusado", "Confira o formato, o peso de até 500 KB e as dimensões. O ícone em PNG precisa ser quadrado, e WebP não é aceito no ícone. Em SVG, a recusa mais comum é o arquivo sem desenho vetorial, só com texto ou com uma imagem embutida. Converta os textos em curvas e exporte a arte como vetor."],
      ["Aparece o aviso de que o nome mudou em outra sessão", "Outra pessoa alterou o nome enquanto você editava. Revise o texto e salve de novo."],
      ["A cor foi recusada", "O código precisa ter `#` e seis letras ou números, de 0 a 9 e de a a f, como `#1d4ed8`. Se a recusa citar o contraste, escolha um tom mais escuro."],
    ],
    related: ["certificado-do-curso", "modulos", "portal-publico", "tela-de-acesso"],
  },
  {
    slug: "tela-de-acesso",
    category: "configuracoes",
    title: "Personalizar a tela de acesso",
    summary: "Escolha o layout, o título, a descrição, o fundo e a logo da tela em que os alunos entram, criam a conta e recuperam a senha.",
    need: ["Uma conta de administrador.", "Para usar uma imagem própria no fundo, um arquivo PNG, JPG ou WebP com pelo menos 1920 × 1080 pixels."],
    sections: [
      {
        title: "Escolher o layout",
        steps: [
          "No painel, clique em **Configurações** e abra a aba **Tela de acesso**.",
          "Clique num dos cinco layouts: **Clássico**, **Moderno**, **Tela dividida**, **Tela cheia** ou **Flutuante**. A pré-visualização muda na hora.",
          "Para trocar de lado o formulário e a área do título, ligue **Alternar disposição**.",
        ],
        note: "O **Clássico** mostra só o formulário, no centro da página, como a tela de entrar de antes. O título, a descrição e o plano de fundo não aparecem nele.",
      },
      {
        title: "Escrever o título e a descrição",
        steps: [
          "Abra a aba **Textos**.",
          "Escreva o **Título de destaque**, com até 100 caracteres, e a **Descrição**, com até 300. O contador abaixo de cada campo mostra quantos já foram usados, e as quebras de linha da descrição aparecem na tela.",
          "Em **Cor do título e descrição**, escolha **Preto** ou **Branco**, a que der mais contraste com o fundo.",
        ],
        note: "Campo em branco some da tela de acesso.",
      },
      {
        title: "Escolher o plano de fundo",
        steps: [
          "Abra a aba **Plano de fundo**.",
          "Em **Planos de fundo**, clique numa das amostras: **Padrão**, **Anéis**, **Grade**, **Linhas**, **Pontos**, **Xadrez**, **Mosaico** ou **Gradiente**.",
        ],
        note: "O **Padrão** é um fundo escuro neutro. Os outros são coloridos e usam a **Cor da marca**, que aparece no alto da aba. Para trocá-la, clique em **Alterar a cor da marca**, que leva ao campo em [Plataforma e marca](/ajuda/marca-da-plataforma). Salvar com um fundo pronto apaga a imagem enviada; para voltar a ela, envie de novo.",
      },
      {
        title: "Usar uma imagem própria no fundo",
        steps: [
          "Na aba **Plano de fundo**, em **Ou envie seu próprio arquivo**, clique em **Anexar imagem**.",
          "Escolha um arquivo PNG, JPG ou WebP com pelo menos 1920 × 1080 pixels e até 20 MB. Enquanto aparece **Otimizando a imagem…**, a plataforma reduz o peso do arquivo sem perda visível.",
          "A imagem entra nas amostras como **Imagem**, já marcada, e aparece na pré-visualização. Clique em **Salvar**.",
        ],
        note: "Só a versão otimizada é enviada, e ela precisa ficar com até 500 KB. A imagem cobre a área do título e pode ser cortada nas bordas, conforme o tamanho da tela. Se clicar num fundo pronto antes de salvar, a imagem não é enviada.",
      },
      {
        title: "Trocar a logo da tela de acesso",
        steps: [
          "Abra a aba **Logotipo**. A linha mostra qual logo está em uso, **Logo de Plataforma e marca** ou **Logo exclusiva da tela de acesso**.",
          "Clique em **Trocar logo**, o ícone de lápis, e escolha um arquivo SVG, PNG ou WebP de até 500 KB. PNG e WebP precisam de pelo menos 240 × 60 px.",
          "Confira o nome do arquivo na linha e a logo na pré-visualização e clique em **Salvar**.",
        ],
        note: "A logo enviada aqui vale só para a tela de acesso, nos dois temas. Para voltar à logo de [Plataforma e marca](/ajuda/marca-da-plataforma), a colorida no tema claro e a branca no escuro, clique em **Remover logo exclusiva**, o ícone de lixeira, e salve.",
      },
      {
        title: "Conferir e salvar",
        steps: [
          "Confira a **Pré-visualização**, que mostra a tela de entrar com as alterações. Para ver no tamanho da janela, clique em **Visualizar em tela cheia**.",
          "Clique em **Salvar** e espere a mensagem **Tela de acesso salva**. O layout, os textos, o fundo e a logo são gravados de uma vez.",
        ],
        note: "**Cancelar** descarta o que ainda não foi salvo e volta à tela publicada.",
      },
      {
        title: "Onde a personalização aparece",
        list: [
          "Nas sete telas de acesso: entrar, criar conta, esqueci a senha, nova senha, confirmar email, primeira senha do convite e código de segurança.",
          "O questionário **Complete seu perfil**, do primeiro acesso, continua com a moldura própria.",
          "Nos layouts com área de título, a logo fica acima do formulário; no **Clássico**, no topo da página, como antes. Com o [portal público](/ajuda/portal-publico) ligado, ela leva ao catálogo.",
          "No celular, nos layouts com área de título, essa área vira uma faixa no topo, só com o título, e o formulário vem logo abaixo. Na **Tela cheia** e no **Flutuante**, a faixa vale também no tablet, abaixo de 960 px de largura, para o título não ficar espremido ao lado do formulário.",
        ],
      },
    ],
    trouble: [
      ["A tela de entrada não mudou", "Instalações anteriores à versão 2.18.0 ficam no **Clássico** até alguém salvar a personalização. Escolha o layout e clique em **Salvar**."],
      ["O título ficou difícil de ler", "Troque a **Cor do título e descrição** ou o plano de fundo e confira na pré-visualização antes de salvar."],
      ["A imagem foi recusada", "O plano de fundo aceita PNG, JPG ou WebP com pelo menos 1920 × 1080 pixels e até 20 MB; GIF não é aceito. Depois de otimizada, a imagem precisa ficar com até 500 KB. Se a recusa citar o peso, exporte a imagem de novo em JPG ou WebP, com mais compressão, e envie outra vez. A imagem também é recusada quando, mesmo otimizada, passa de 4096 px em qualquer lado, seja panorama ou não. Nesse caso, recorte ou reduza a imagem e envie de novo."],
    ],
    related: ["marca-da-plataforma", "portal-publico"],
  },
  {
    slug: "modulos",
    category: "configuracoes",
    title: "Ligar e desligar recursos da plataforma",
    summary: "Nem toda operação precisa de tudo. Você escolhe quais áreas os alunos enxergam, sem perder nenhum dado.",
    sections: [
      {
        title: "Ligar ou desligar",
        steps: [
          "No painel, clique em **Configurações** e abra a aba **Módulos**.",
          "Clique no interruptor do recurso. A mudança vale na hora.",
        ],
      },
      {
        title: "O que pode ser desligado",
        list: [
          "**Comunidade** tira o fórum do ar. Os comentários de aula continuam, porque fazem parte de Cursos.",
          "**Materiais** esconde a biblioteca. Os anexos de cada aula continuam.",
          "**Podcasts e masterclasses** esconde o acervo de episódios.",
          "**Ranking** esconde a classificação. Os pontos seguem sendo contados.",
          "**Encontros ao vivo** esconde a agenda e as gravações.",
          "**Suporte** fecha a abertura e o acompanhamento de chamados pelos alunos. Eles deixam de ver também os chamados em andamento, então resolva os abertos antes de desligar.",
          "**Central de ajuda** esconde esta central dos alunos. A equipe continua vendo.",
          "**Feedback dos alunos** tira o botão de feedback do topo.",
          "**Prateleira** mostra as ferramentas e os repositórios indicados pela equipe. Ela começa desligada, e o nome, a frase e os itens ficam em **Conteúdo**, no painel, como explica [Montar a Prateleira](/ajuda/administracao-prateleira).",
        ],
      },
      {
        title: "O que nunca desliga",
        intro: "**Cursos** e **Certificados** são o centro da plataforma e ficam sempre ativos. As exportações de dados também não dependem de nenhum módulo.",
      },
      {
        title: "O que acontece ao desligar",
        list: [
          "O recurso some do menu do aluno, e o endereço mostra **Recurso indisponível**.",
          "Nenhum dado é apagado. Ao religar, tudo volta como estava.",
          "A equipe continua acessando o painel daquele módulo, com o selo **Desativado**, e pode preparar conteúdo.",
        ],
        warn: "Em encontros ao vivo, quem já recebeu o link da sala continua conseguindo abrir pelo Zoom ou pelo Meet. Para encerrar de vez, troque o link na própria sala.",
      },
    ],
    related: ["administracao", "marca-da-plataforma"],
  },
  {
    slug: "portal-publico",
    category: "configuracoes",
    title: "Abrir os cursos ao público",
    summary: "Com o portal público ligado, quem ainda não tem conta vê o catálogo, a página de cada curso e as aulas de prévia, e os cursos podem aparecer nos buscadores.",
    need: [
      "Uma conta de administrador.",
      "Os cursos que vão aparecer em **Publicado**, com capa e descrição revisadas.",
      "O trecho do servidor web descrito no guia de instalação, para o Google e as redes sociais lerem as páginas.",
    ],
    sections: [
      {
        title: "Ligar e desligar o portal",
        steps: [
          "No painel, clique em **Configurações** e abra a aba **Portal público**.",
          "Em **Acesso de visitantes**, clique no interruptor **Portal público**.",
          "Espere a mensagem **Portal público ligado**. A partir daí, a página inicial da plataforma é o catálogo aberto.",
        ],
        note: "Desligado, tudo volta a ser como antes. A primeira tela é a de entrar, os links públicos levam a ela e o mapa do site sai do ar. Nada é apagado.",
      },
      {
        title: "O que o visitante vê",
        list: [
          "No topo, a sua marca, **Entrar** e, se o cadastro estiver aberto, **Criar conta**.",
          "Com a [Prateleira](/ajuda/modulos) ligada, o topo das páginas públicas mostra também **Cursos** e o nome dela, e a página dela abre para visitantes em `/prateleira`.",
          "Na página inicial, o catálogo com os cursos publicados, cada um com capa, nome, descrição curta e nota, e a busca.",
          "Na página de cada curso, a ementa, a aula de prévia em destaque com **Assistir à prévia**, a nota média, os depoimentos marcados e os planos que liberam o curso, com o botão de compra de cada um.",
          "As aulas fechadas aparecem com cadeado. Clicar numa delas leva à tela de entrar e, depois do login, de volta à aula.",
          "A nota só aparece a partir de 5 avaliações. Os depoimentos são os que você marca em [Avaliações](/ajuda/avaliacoes).",
          "Rascunho, o conteúdo da aula que não é de prévia e plano inativo nunca aparecem.",
        ],
        note: "Quem já tem conta e abre um link público vai direto para a mesma página dentro da área de membros, sem perder o endereço.",
      },
      {
        title: "Editar o topo do catálogo",
        steps: [
          "Na aba **Portal público**, em **Topo do catálogo**, preencha o **Título do topo**, com até 80 caracteres. O padrão é `Cursos`.",
          "Se quiser, escreva a **Frase do topo**, com até 200 caracteres. Vazia, o catálogo fica sem frase.",
          "Clique em **Salvar topo do catálogo** e espere a mensagem **Topo do catálogo salvo**.",
        ],
        note: "O título também vai na imagem de compartilhamento do catálogo.",
      },
      {
        title: "Deixar um curso fora do portal",
        intro: "Ligar o portal abre todos os cursos em **Publicado**. Para manter um deles só para os membros, esconda o curso.",
        steps: [
          "Em **Cursos e aulas**, abra o curso.",
          "Na aba **Curso**, marque **Esconder do portal público**.",
          "Clique em **Salvar curso**.",
        ],
        list: [
          "O curso sai do catálogo aberto, do mapa do site e das páginas públicas, e as prévias dele não abrem para visitantes.",
          "Para os membros nada muda.",
        ],
      },
      {
        title: "Escolher as aulas de prévia",
        intro: "A aula de prévia é a amostra do curso para quem ainda não comprou.",
        steps: [
          "Em **Estrutura e aulas**, abra a aula pelo lápis.",
          "Marque **Aula de prévia liberada aos membros e, com o portal ligado, aos visitantes**.",
          "Clique em **Salvar conteúdo**.",
        ],
        list: [
          "O visitante assiste ao vídeo e lê a descrição. Comentários, notas, materiais, progresso e avaliação ficam para quem tem conta.",
          "A aula traz uma chamada para entrar, ou para criar a conta quando o cadastro está aberto, e o botão **Ver o curso**.",
        ],
        warn: "Com o portal ligado, qualquer pessoa com o link assiste à prévia, mesmo sem conta. Marque só o que pode circular.",
      },
      {
        title: "A imagem de compartilhamento",
        intro: "Ao colar o link do catálogo ou de um curso no WhatsApp, no LinkedIn ou no Facebook, aparece uma imagem feita pela plataforma. Você não precisa enviar nada.",
        list: [
          "O fundo é a **Cor da marca**, escolhida em [Plataforma e marca](/ajuda/marca-da-plataforma).",
          "Por cima, em branco, vão a **Logo branca**, o nome do curso, uma linha da descrição e os números de aulas, duração e nota.",
          "A logo branca entra em SVG ou em PNG de até 2048 × 512 px, ou outra medida com a mesma área. Em WebP, em PNG maior ou sem logo branca, a imagem mostra o nome da instalação no lugar da logo.",
          "Na imagem do catálogo, o título é o **Título do topo**.",
          "A imagem é refeita sozinha quando o que ela mostra muda.",
        ],
        note: "As redes sociais guardam a imagem por um tempo, então um link já compartilhado pode continuar com a versão anterior.",
      },
      {
        title: "Mapa do site e buscadores",
        list: [
          "Em **Endereços públicos**, a aba mostra o **Endereço do portal** e o do **Mapa do site**, que lista o catálogo, os cursos e as aulas de prévia. Para acelerar a chegada ao Google, envie o endereço do mapa no Google Search Console.",
          "As páginas da área de membros ficam fora dos buscadores.",
          "Com o portal desligado, o mapa do site não abre.",
        ],
        warn: "Para o Google e as redes sociais verem as páginas, a instalação precisa encaminhar as rotas públicas para a Edge portal, como explica o guia de instalação. Sem esse trecho, o visitante ainda vê o portal no navegador, mas as capas dos cursos dão lugar ao nome do curso, os links compartilhados saem sem a imagem e o mapa do site não abre.",
      },
    ],
    trouble: [
      ["Abro o endereço do portal e caio nos cursos da área de membros", "Com a sessão aberta, a plataforma leva você à área completa. Para ver como um visitante, abra o **Endereço do portal** numa janela anônima."],
      ["Um curso publicado não aparece no catálogo aberto", "Confira se ele está em **Publicado** e se **Esconder do portal público** está desmarcado na aba **Curso** do editor."],
      ["A prévia não abre para o visitante", "A aula, a seção, o módulo e o curso precisam estar em **Publicado**, a aula marcada como prévia e o curso sem **Esconder do portal público**."],
      ["O link compartilhado sai sem imagem", "Falta o trecho do servidor web descrito no guia de instalação, ou a rede social ainda guarda a versão antiga do link."],
    ],
    related: ["marca-da-plataforma", "criar-curso", "avaliacoes"],
  },
  {
    slug: "perguntas-do-primeiro-acesso",
    category: "configuracoes",
    title: "Configurar as perguntas do primeiro acesso",
    summary: "No primeiro acesso, cada membro informa o nome completo e o nome da empresa, que são sempre obrigatórios. Você escolhe as demais perguntas, a ordem e quais são obrigatórias.",
    sections: [
      {
        title: "Criar uma pergunta",
        steps: [
          "No painel, clique em **Configurações**. A aba **Onboarding** abre primeiro.",
          "Clique em **Adicionar pergunta**.",
          "Em **Campo do perfil**, escolha a que informação a pergunta se refere, como **Segmento** ou **Tamanho da equipe**. Cada campo aceita uma única pergunta.",
          "Escreva a **Pergunta** como o membro vai ler.",
          "Escolha o **Tipo de resposta**, entre **Texto curto**, **Texto longo** e **Lista de opções**.",
          "Se for lista, escreva as alternativas em **Opções, uma por linha**.",
          "Marque **Obrigatória** se a resposta não puder ficar em branco, e mantenha **Ativa** marcada.",
          "Clique em **Salvar pergunta**.",
        ],
      },
      {
        title: "Mudar a ordem",
        steps: ["Use **Subir** e **Descer** em cada linha."],
      },
      {
        title: "Tirar uma pergunta",
        intro: "Perguntas não são excluídas, só desativadas.",
        steps: [
          "Clique em **Editar pergunta**.",
          "Desmarque **Ativa** e clique em **Salvar pergunta**.",
        ],
      },
      {
        title: "Como as perguntas aparecem para o membro",
        list: [
          "Listas com até 8 opções aparecem como cartões de escolha, mais fáceis de responder no celular.",
          "O membro pode rever as respostas depois em **Configurações**, aba **Sua empresa**.",
        ],
      },
    ],
    trouble: [
      ["Aparece o aviso de que já existe um registro com esses dados", "Já há uma pergunta para aquele campo do perfil. Edite a existente."],
      ["Aparece o aviso para configurar as opções", "Uma lista ativa precisa de pelo menos uma opção."],
    ],
    related: ["documentos-legais", "membros"],
  },
  {
    slug: "documentos-legais",
    category: "configuracoes",
    title: "Publicar os termos de uso e a política de privacidade",
    summary: "Os dois documentos precisam estar publicados para a plataforma aceitar cadastros e vendas.",
    sections: [
      {
        title: "Publicar um documento",
        steps: [
          "No painel, clique em **Configurações** e abra a aba **Documentos legais**.",
          "Clique em **Nova versão**.",
          "Em **Tipo**, escolha **Termos de uso** ou **Privacidade**.",
          "Preencha a **Versão**, como `1.0`, e o **Título**.",
          "Cole o texto completo em **Texto integral**.",
          "Desmarque **Demonstração, sem validade jurídica**.",
          "Marque **Publicado** e clique em **Salvar documento**.",
          "Repita para o outro tipo.",
        ],
        warn: "A caixa de demonstração já vem marcada em documentos novos. Enquanto ela estiver marcada, o cadastro e o pagamento ficam bloqueados.",
      },
      {
        title: "Atualizar um texto",
        intro: "Depois que alguém aceita uma versão, o texto dela fica travado. Para mudar, publique uma versão nova. Assim fica preservado o que cada pessoa aceitou.",
        steps: [
          "Clique em **Nova versão** e escolha o **Tipo**.",
          "Em **Versão**, use um número novo, como `1.1`. Repetir um número já usado é recusado.",
          "Preencha o **Título**, cole o texto novo em **Texto integral** e desmarque **Demonstração, sem validade jurídica**.",
          "Marque **Publicado** e clique em **Salvar documento**. A versão anterior do mesmo tipo sai do ar sozinha.",
        ],
      },
      {
        title: "Sobre o conteúdo",
        intro: "A plataforma não fornece textos jurídicos. Publique documentos revisados por quem responde legalmente pela sua operação.",
      },
    ],
    trouble: [
      ["O cadastro continua fechado", "Confira se os dois tipos estão publicados e sem a marca de demonstração."],
      ["Aparece o aviso de que já existe um registro com esses dados", "Já existe um documento desse tipo com o mesmo número de versão. Use um número novo, como `1.1`."],
    ],
    related: ["planos", "privacidade-e-auditoria"],
  },
  {
    slug: "privacidade-e-auditoria",
    category: "configuracoes",
    title: "Atender pedidos de privacidade e consultar a auditoria",
    summary: "Duas abas guardam a memória da operação. Uma registra os pedidos de privacidade dos membros, a outra mostra quem fez o quê no painel.",
    sections: [
      {
        title: "Atender um pedido de privacidade",
        steps: [
          "No painel, clique em **Configurações** e abra a aba **Privacidade**.",
          "Veja o tipo do pedido e o nome do membro, que a tela chama de titular. Os abertos aparecem primeiro.",
          "Cumpra o pedido fora desta tela. O painel não tem botão para excluir uma conta, e esse trabalho fica com quem cuida do servidor da instalação.",
          "Escolha a **Nova situação**, escreva o **Motivo do registro** e clique em **Registrar atendimento**.",
        ],
        list: [
          "Enquanto a exclusão não é feita, você pode usar **Suspender acesso** na [ficha do membro](/ajuda/membros).",
          "A exportação é feita pelo próprio aluno, em **Configurações**, aba **Privacidade**, botão **Exportar meus dados**.",
          "Depois de **Concluído** ou **Recusado**, o pedido não muda mais.",
        ],
        warn: "Registrar o atendimento não exporta nem apaga dados. A tela guarda o histórico da decisão. A execução do pedido é sua, respeitando o que a lei manda manter.",
      },
      {
        title: "Consultar a auditoria",
        intro: "A auditoria é só de leitura. Ninguém edita nem apaga um registro.",
        steps: [
          "Em **Configurações**, abra a aba **Auditoria**.",
          "Digite a ação, a pessoa ou o alvo em **Buscar por ação, ator ou alvo** e pressione Enter.",
          "Leia cada linha. Ela mostra data e hora, quem fez, o que fez, sobre o quê e o motivo informado.",
        ],
      },
      {
        title: "O que fica registrado",
        list: [
          "Mudanças de papel, cortesias, suspensões e revogações.",
          "Decisões de moderação.",
          "Exportações de listas em arquivo CSV.",
          "Alterações nas integrações, sem os valores das chaves.",
          "Módulos ligados e desligados.",
        ],
      },
    ],
    related: ["equipe-e-papeis", "documentos-legais"],
  },
];
