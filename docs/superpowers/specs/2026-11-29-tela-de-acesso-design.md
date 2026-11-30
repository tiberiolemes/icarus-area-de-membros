# Tela de acesso personalizável

Desenho conversado com o Tibério em 29/nov/2026. Segundo de três projetos (portal público, tela de acesso, Prateleira).

## Intenção

Hoje entrar, criar conta, esqueci a senha, confirmar email e o código de segurança usam um cartão simples sobre fundo neutro. O Tibério quer a tela de acesso no modelo "split" 70/30 e 100% personalizável pelo admin, como o painel de personalização de login da Talko que ele enviou. Com o portal público, essa tela vira o ponto em que o visitante decide criar a conta, então ela precisa vender, não só autenticar.

## Referência visual

As quatro telas enviadas são a especificação visual (regra do Tibério: layout enviado se segue). Estão em `~/ai/projetos/icarus-area-de-membros/imagens/2026-11-29-tela-de-acesso/`:

- `04-layouts-e-textos.png`: os cinco layouts, **Alternar disposição** e a aba Textos.
- `02-plano-de-fundo.png`: a aba Plano de fundo com os fundos prontos e o envio de imagem.
- `01-logotipo.png`: a aba Logotipo.
- `03-preview-flutuante.png`: a pré-visualização com **Visualizar em tela cheia**, **Cancelar** e **Salvar**.

## Objetivos

- Cinco layouts: **Clássico**, **Moderno**, **Tela dividida**, **Tela cheia** e **Flutuante** (decisão do Tibério: os cinco). O padrão é o split 70/30: o lado visual (título, descrição e fundo) com 70% da largura e o formulário com 30% (decisão do Tibério).
- **Alternar disposição**: inverte o lado do formulário e do lado visual.
- Aba **Textos**: **Título de destaque** (até 100 caracteres), **Descrição** (até 300) e **Cor do título e descrição** (Preto ou Branco). Campo em branco some da tela.
- Aba **Plano de fundo**: os fundos prontos **Padrão**, **Anéis**, **Grade**, **Linhas**, **Pontos**, **Xadrez**, **Mosaico** e **Gradiente**, desenhados no navegador numa cor escolhida, ou uma imagem enviada.
- Aba **Logotipo**: usa por padrão a logo de Plataforma e marca; o admin pode enviar uma logo só da tela de acesso, e removê-la para voltar à logo geral.
- **Pré-visualização** ao vivo no painel, com **Visualizar em tela cheia**, e **Cancelar** e **Salvar** no rodapé.
- A mesma aparência vale para entrar, criar conta, esqueci a senha, nova senha, confirmar email, definir a primeira senha do convite e código de segurança. O questionário "Complete seu perfil" (`/onboarding`) continua com a moldura própria, porque é uma tela larga de dentro da área.

## Não objetivos

- Mudar os campos, as regras de login, o Turnstile, o segundo fator ou os textos de erro.
- Login social (fica para o PR "Entrar com Google").
- Vários temas por página ou tela de acesso diferente por curso.

## Antiobjetivos

- Tela de acesso bonita no desktop e quebrada no celular: em 360 px o lado visual vira uma faixa curta em cima (ou some, no Clássico) e o formulário ocupa a tela.
- Texto ilegível sobre o fundo escolhido: a cor do texto (Preto ou Branco) é do admin, mas a pré-visualização mostra o resultado e o formulário fica sempre sobre superfície própria, com contraste do DS.
- Imagem de fundo pesada atrasando o login.
- Configuração parcial salva: a personalização é salva inteira ou não é salva.

## Restrições

- A referência diz que os fundos coloridos seguem a cor da aba Cores. Aqui eles seguem a **Cor da marca** de Plataforma e marca, criada no projeto do portal (decisão do Tibério); a aba Plano de fundo mostra essa cor e leva até o campo.
- Imagens enviadas seguem a otimização do Icarus desde a 2.12.0 (imagem até 500 KB depois de otimizada) em vez do limite de 20 MB da referência; o bucket público `icarus-brand` já guarda logo, ícone e assinatura, e a Edge `upload` é a única que grava nele.
- Só admin personaliza; a leitura da personalização é pública (a tela de acesso é vista sem conta), pelo `app_public_context`, que já é uma das duas funções para visitante. Nada além do necessário para desenhar a tela entra no contexto público.
- Turnstile continua em todas as telas de acesso. AJAX, foco, erros e 44 px como hoje. CSP do Caddy: imagens só do Storage já liberado.
- Regras de sempre: migration com `begin;` e `commit;`, funções recriadas da última definição, grants mínimos, DS Icarus, dois temas, ajuda e tour com a tela, demo respondendo igual, sem travessão como separador. A instalação do Tibério recebe tudo pela readaptação de sempre.

## Abordagens consideradas

- **Escolhida: configuração da instalação num registro só (layout, inverter, textos, cor do texto, fundo pronto ou imagem, cor, logo própria) lida pelo contexto público e desenhada pelo frontend**; os fundos prontos são CSS ou SVG gerados no navegador a partir da cor, sem imagens a guardar. Um caminho para a tela real e para a pré-visualização, que usam o mesmo componente.
- Descartada: fundos prontos como imagens no Storage. Teria de gerar uma imagem por cor e por fundo e mantê-las em sincronia.
- Descartada: um layout só (split) com ajustes. O Tibério escolheu os cinco.

## Escolhas minhas, para o Tibério conferir

- Instalações novas começam no **Tela dividida** em 70/30, com o lado visual à esquerda e o formulário à direita. Instalações existentes mantêm o visual de hoje (**Clássico**) até o admin salvar a personalização, como o portal, que não muda nada sem o admin ligar.
- A logo fica sempre dentro da área do formulário, sobre a superfície própria dele, como na pré-visualização da referência; assim ela continua legível sobre qualquer fundo. Em 360 px, a faixa do lado visual mostra só o título.
- A logo própria da tela de acesso é uma imagem só, como na referência, opcional, e cai na logo de Plataforma e marca (variante para fundo claro) quando removida.
- Este projeto começa depois de o portal ser mesclado, porque os dois recriam `app_public_context` e mexem na moldura de `access.tsx`. Com o portal ligado, a tela de acesso continua em tela inteira, e a logo leva de volta ao catálogo.

## Deixado para quem constrói

- Proporções exatas dos outros quatro layouts, seguindo as miniaturas da referência.
- Desenho exato de cada fundo pronto, seguindo as miniaturas.
- Onde a tela de personalização fica no painel (proposta: aba **Tela de acesso** em Plataforma e marca).

## Verificação

- Testes de banco: só admin salva; o contexto público devolve só os campos da tela de acesso; valores fora da lista recusados; textos com limite.
- Testes de tela: cada layout e o inverter, campo em branco somindo, cor do texto, fundo pronto e imagem, logo própria e volta à geral, pré-visualização igual à tela real, Cancelar descartando, Salvar com AJAX.
- Navegador: as sete telas de acesso em cada layout, 360 e 1280, claro e escuro, com o Turnstile carregando.
