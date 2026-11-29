# Portal público

Desenho conversado com o Tibério em 29/nov/2026. Primeiro de três projetos, nesta ordem: portal público, tela de acesso personalizável e Prateleira (módulo).

## Intenção

Hoje a primeira tela do Icarus é o login. Quem não tem conta não vê nada além do contexto público da instalação e da validação de certificado, então o curso não se vende sozinho e o Google não tem o que indexar. O Tibério quer que a página inicial seja o portal: o visitante navega pelo catálogo, abre a página do curso, assiste às aulas de prévia e só cria conta ou entra quando clica para assistir uma aula fechada. O objetivo é o portal ser útil sem conta e ranquear no Google. A Prateleira, que vem depois, ganha a página pública por esse caminho.

## Objetivos

- Sem conta, o visitante vê o catálogo, a página de cada curso e as aulas marcadas como prévia (decisão do Tibério).
- O catálogo é a página inicial do visitante (opção A, decisão do Tibério), com título e frase editáveis no topo.
- Clicar numa aula fechada leva a criar conta ou entrar e, depois, de volta à aula pedida.
- **Comprar** (2.16.0) funciona na página pública do curso, como já funciona sem conta.
- Cada página pública sai com título, descrição, endereço canônico, imagem de compartilhamento e dados estruturados prontos no HTML, e entra num sitemap.
- Imagem de compartilhamento automática no estilo do GitHub (opção 1, decisão do Tibério): fundo na cor da marca, logo, nome do curso ou da página, uma linha de descrição e os números (aulas, duração e nota a partir de 5 avaliações), 1200 × 630.
- Ligar o portal publica todos os cursos publicados e suas aulas de prévia; cada curso tem **Esconder do portal público** para ficar de fora (decisão do Tibério).
- **Cor da marca** nova em Plataforma e marca, usada pela imagem de compartilhamento e, no projeto seguinte, pelos fundos da tela de acesso (decisão do Tibério).

## Não objetivos

- Abrir comunidade, materiais, podcasts, encontros, ranking, perfil, certificados emitidos ou aulas que não são prévia.
- Comentários, avaliação ou progresso para visitante.
- Página de entrada antes do catálogo (opção B, descartada pelo Tibério).
- Imagem de compartilhamento com a capa do curso (opção 2, descartada).
- Tela de acesso nova e Prateleira (projetos seguintes).

## Antiobjetivos

- Expor rascunho, aula que não é prévia, plano inativo, dado de aluno além do que a página do curso já mostra aos membros (nota média e depoimentos marcados pelo admin), papel da equipe ou qualquer coisa de instalação com o portal desligado.
- Mudar o comportamento das instalações existentes sem o admin ligar o portal.
- Duas URLs diferentes para o mesmo curso brigando no Google.
- Página pública que o Google vê vazia (só o `<div id="root">`).

## Restrições

- Contrato atual: `anon` só executa `app_public_context` e `app_certificate`, com comentário `anon-ok` e DTO mínimo. Toda RPC nova para visitante segue o mesmo padrão e entra no contrato, com teste de que não vaza nada fora do DTO.
- `index.html` hoje tem `robots noindex,nofollow`. Com o portal desligado, continua assim; com ele ligado, as páginas públicas passam a `index,follow` e o resto da aplicação continua `noindex`.
- A Edge `media` hoje exige login. Assistir à prévia sem conta precisa de um caminho de mídia para visitante restrito a aula de prévia de curso publicado, com limite de uso.
- Regras de sempre: RLS e grants mínimos, migrations com `begin;` e `commit;` em linhas próprias, funções recriadas da última definição, DS Icarus, 44 px, 360 px, dois temas, AJAX, ajuda e tour com a tela, demo respondendo igual, sem travessão como separador, Turnstile nos formulários públicos de conta.
- A instalação do Tibério usa prefixo `ica_` e banco compartilhado; tudo novo precisa caber na readaptação de sempre (inventário de funções incluído).

## Abordagens consideradas para o HTML público e a imagem

- **Escolhida: uma Edge Function monta o HTML das páginas públicas a cada pedido e gera a imagem de compartilhamento sob demanda.** O servidor web encaminha só as rotas públicas (`/`, páginas de curso e de aula de prévia, `sitemap.xml`, `robots.txt` e as imagens) para a Edge, que devolve o `index.html` da aplicação com título, descrição, `canonical`, Open Graph, dados estruturados e o conteúdo visível já em HTML; o resto continua estático com o fallback de hoje. A imagem (1200 × 630) é gerada na Edge na primeira vez e guardada num bucket público, com a versão do conteúdo no nome, então só é refeita quando o curso muda. Com o portal desligado, a Edge devolve o `index.html` de hoje, com `noindex`, e despublicar, tirar uma prévia ou desligar o portal valem na hora. Custo: um trecho novo no Caddy (documentado em `operations.md`, como os cabeçalhos de hoje) e alguma latência na primeira resposta de cada página.
- Descartada: páginas pré-geradas por script com agendamento. A verificação do construtor mostrou que também exige trecho novo no servidor, Node e agendador na máquina do site, conflita com o envio por rsync do frontend e deixa no ar, até o próximo ciclo, o que foi despublicado ou o portal desligado.
- Descartada: só meta tags pela própria aplicação no navegador. O Google até renderiza JavaScript, mas WhatsApp, LinkedIn e Facebook não, e a imagem de compartilhamento não apareceria.

## Como funciona

- **Interruptor:** **Portal público** em Configurações, desligado nas instalações existentes e nas novas. A instalação do Tibério liga depois de publicar. Desligado, tudo segue como hoje.
- **Esconder do portal público:** marcação no editor do curso, desligada por padrão. Curso escondido não entra no catálogo público, no sitemap nem nas páginas montadas pela Edge, e suas prévias não abrem para visitante; para membros nada muda.
- **Cor da marca:** campo em Plataforma e marca com amostras e código de cor, preto como padrão, com conferência de contraste do texto branco sobre ela; entra no contexto público para a imagem e para a tela de acesso.
- **Rotas:** cada curso e cada aula de prévia têm um endereço público canônico, que também vale para o membro logado (o membro vê a versão completa no mesmo endereço ou é levado à rota atual da área sem perder o link). O catálogo público é a raiz `/`. Os endereços da área (`/app/...`) continuam funcionando.
- **Cabeçalho do visitante:** marca, **Entrar** e **Criar conta**. Sem barra lateral da área.
- **Catálogo do visitante:** os cursos publicados com capa, nome, descrição curta, nota quando houver, busca e filtros que o catálogo já tem, e o título e a frase do topo editáveis no painel.
- **Página pública do curso:** a mesma página do curso, com ementa, aulas marcadas, prévia destacada, nota média, depoimentos e os planos que liberam com **Comprar**. Aula fechada mostra cadeado e leva a criar conta ou entrar, com volta à aula.
- **Aula de prévia:** vídeo e descrição, sem comentários, notas, materiais, progresso nem avaliação, com chamada para criar conta.
- **SEO:** título, descrição, `canonical`, Open Graph, Twitter card e dados estruturados (`Course`, `ItemList` no catálogo) em cada página pública; `sitemap.xml` só com páginas públicas; `robots.txt` liberando as públicas e bloqueando `/app`.
- **Imagem de compartilhamento:** molde único da opção 1 com a logo da instalação sobre a cor da marca; a do catálogo usa o título do topo.
- **Depoimentos:** passam a aparecer para qualquer visitante, inclusive os já marcados (decisão do Tibério). Com o portal ligado, o aviso do formulário de avaliação de curso diz que o comentário pode aparecer como depoimento na página do curso, aberta ao público, com o primeiro nome e a inicial do sobrenome; com ele desligado, fica o aviso de hoje.

## Decisões do Tibério (29/nov/2026)

- A página inicial é o portal, não o login; o login entra ao clicar para assistir.
- Sem conta: catálogo, página do curso e aulas de prévia.
- O catálogo é a home do visitante (opção A).
- Imagem de compartilhamento automática no estilo do GitHub (opção 1).
- A Prateleira será um módulo ativável no admin e usará o portal para ser pública.
- Ligar o portal publica todos os cursos, com **Esconder do portal público** por curso.
- Depoimentos já marcados vão para a página pública, com o aviso novo.
- Criar **Cor da marca** em Plataforma e marca.

## Escolhas minhas, para o Tibério conferir

- Interruptor **Portal público** desligado por padrão.
- HTML público montado pela Edge a cada pedido, com a imagem guardada por versão do conteúdo.
- Preço e planos aparecem no HTML e nos dados estruturados, sempre atuais porque a página é montada a cada pedido.
- Um endereço canônico por curso e por aula de prévia.
- Aula de prévia sem comentários nem materiais para visitante.

## Deixado para quem constrói

- Formato exato dos endereços públicos, desde que estáveis, canônicos e compatíveis com os atuais.
- Biblioteca para gerar a imagem na Edge (por exemplo, SVG com a fonte Inter convertido em PNG por WebAssembly), sem serviço externo.
- Como o visitante recebe a capa do curso, que hoje só abre por URL assinada com login.
- Limites da mídia de prévia para visitante.
- Como a aplicação troca o HTML pré-gerado pela versão interativa sem piscar.

## Verificação

- Testes de banco: cada RPC de visitante devolve só o DTO previsto, nada com o portal desligado, nada de rascunho, aula fechada, plano inativo, plano fora da lista fora do papel de liberar; grants.
- Testes de tela: catálogo e página do curso sem conta, aula de prévia, clique em aula fechada levando a criar conta ou entrar e voltando, Comprar.
- Edge: HTML de cada página com as meta tags e o conteúdo, `noindex` e nada público com o portal desligado, sitemap só com públicas, imagem refeita só quando o conteúdo muda.
- Navegador: visitante e membro, 360 e 1280, claro e escuro; HTML servido sem JavaScript conferido como o Google vê; prévia de link conferida com um validador de Open Graph.
