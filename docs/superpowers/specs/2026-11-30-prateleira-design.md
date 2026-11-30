# Prateleira

Desenho conversado com o Tibério em 29 e 30/nov/2026. Terceiro projeto da sequência (portal público, tela de acesso, Prateleira). Vai no mesmo PR da tela de acesso, como Icarus 2.18.0 (pedido do Tibério).

## Intenção

O Tibério quer uma página com os repositórios e ferramentas que ele usa e indica, no modelo da Prateleira da Product Weekly (productweekly.com.br/prateleira). Ela serve de arquivo pessoal e de contribuição para a comunidade. Como recurso do Icarus, qualquer instalação pode ligar e dar o nome que quiser (por exemplo, "Ferramentas").

## Objetivos

- Módulo **Prateleira** em Configurações → Módulos, desligado por padrão (decisão do Tibério).
- Nome personalizável por instalação, com "Prateleira" como padrão (decisão do Tibério). O nome aparece no menu, no título da página, no título para o Google, na imagem de compartilhamento e no painel.
- Página `/prateleira`: pública quando o portal está ligado (sitemap, HTML montado pela Edge `portal`, imagem de compartilhamento) e só para membros quando o portal está desligado.
- Cada item tem nome, link, tipo, categoria, descrição de uma linha, "Para que serve" (até 3 tópicos), "Alternativa a…" (opcional), "Como começar", "Precisa de" (nível Fácil, Médio ou Avançado e requisitos como etiquetas), custo (Grátis, Freemium ou Pago), selo **Testado por mim** e destaque **Comece por estas**.
- Ações em cada item: **Abrir**, **Copiar link** e **Copiar pedido de verificação para a sua IA** (texto pronto para colar num assistente antes de instalar).
- Página com busca, filtros por categoria, tipo, nível, "Sem custo" e "Só os testados", o contador "Mostrando X de Y" e as seções "Comece por estas" e as demais.
- Estrelas e data da última atualização do GitHub atualizadas automaticamente, uma vez por dia por item (decisão do Tibério).
- Imagem do item: a prévia que o GitHub gera para o repositório; item que não é do GitHub fica sem imagem (decisão do Tibério).
- Painel em Conteúdo → Prateleira (com o nome escolhido): criar, editar, rascunho ou publicado, reordenar arrastando (como Reordenar já faz), gerenciar categorias.

## Não objetivos

- Envio de imagem por item; votos, comentários ou sugestão de item por visitante; importação em lote; endereço personalizável (a página continua em `/prateleira`; se o Tibério quiser o endereço seguindo o nome, entra depois).
- Download da lista em arquivo.

## Antiobjetivos

- Expor item em rascunho ou a Prateleira com o módulo desligado.
- Depender do GitHub para a página abrir: sem resposta do GitHub, a página mostra o último dado guardado ou nenhum número.
- Gastar a cota da API do GitHub a cada visita.

## Restrições

- Regras de sempre: RLS e grants mínimos, migrations com `begin;` e `commit;` em linhas próprias, funções recriadas da última definição, DS Icarus, 44 px, 360 px, dois temas, AJAX com o guarda de clique duplo, ajuda e tour com a tela, demo respondendo igual, sem travessão como separador.
- Visitante sem conta só lê pelo caminho do portal (RPC `anon-ok` com DTO mínimo, como as do portal) e só com o portal e o módulo ligados.
- A imagem da prévia do GitHub vem de `opengraph.githubassets.com`: a CSP de `img-src` precisa liberar esse domínio, e o guia de operação diz isso.
- A consulta ao GitHub roda no servidor, sem token obrigatório (a API pública aceita 60 consultas por hora por IP); um token opcional nas integrações aumenta o limite. A atualização diária reaproveita o agendamento que a instalação já usa (pg_cron quando existir) ou é disparada pela própria página quando o dado tem mais de 24 h, sem atrasar a resposta.
- A instalação do Tibério recebe pela readaptação de sempre (prefixo `ica_`, inventário de funções, Caddy com o domínio da imagem na CSP).

## Abordagens consideradas

- **Escolhida: tabelas próprias (itens e categorias) com leitura pelo mesmo padrão do portal e um cache dos números do GitHub por item.** A página do membro e a do visitante usam o mesmo componente; a Edge `portal` monta o HTML público.
- Descartada: guardar os itens como "materiais" ou "publicações" da comunidade. Os campos e os filtros são outros, e misturar complicaria as regras de acesso existentes.
- Descartada: consultar o GitHub a cada visita. Gasta a cota e deixa a página lenta.

## Decisões do Tibério

- Prateleira como módulo ativável no admin (29/nov).
- Pública pelo portal (29/nov).
- Estrelas e atualização do GitHub automáticas e imagem pela prévia do GitHub (30/nov).
- Nome personalizável por instalação, por exemplo "Ferramentas" (30/nov).
- Junto da tela de acesso no mesmo PR (30/nov).

## Escolhas minhas, para o Tibério conferir

- O endereço continua `/prateleira` mesmo com outro nome.
- Categorias criadas pelo admin, sem lista fixa; tipos numa lista fixa (App, Skill, Terminal, Biblioteca, Modelo, Componentes, MCP, Plugin, Dados, Ferramenta).
- O pedido de verificação para a IA é um texto fixo do Icarus com o nome e o link do item.
- Sem os números do GitHub em item que não é repositório.
- A página tem a seção "Comece por estas" (itens em destaque) e, abaixo, a lista única dos demais itens, na ordem arrastada no painel; a ordem é global, e as categorias servem de filtro, sem ordem própria (aparecem em ordem alfabética).
- Gerenciar categorias é criar, renomear e excluir; categoria com itens não é excluída.
- Frase de apresentação opcional, editável junto do nome, usada no topo da página, na descrição para o Google e no Open Graph; sem ela, o topo mostra só o nome.
- Com o portal ligado e o módulo ligado, o cabeçalho do visitante em todas as páginas públicas ganha os links "Cursos" e o nome da Prateleira; com o módulo desligado, o cabeçalho fica como na 2.17.0.
- "Como começar" é texto simples com quebras de linha, mostrado em bloco de fonte monoespaçada, sem texto rico.
- "Copiar link" copia o endereço externo do item, o mesmo de "Abrir".

## Deixado para quem constrói

- Formato exato do cartão e dos filtros, seguindo a referência e o DS.
- Como disparar a atualização diária em cada tipo de instalação.
- Limites de tamanho dos campos.

## Verificação

- Testes de banco: módulo desligado não entrega nada; rascunho nunca aparece; visitante só com portal e módulo ligados; grants; nome personalizado no contexto público.
- Testes da Edge: HTML público da Prateleira, sitemap, consulta ao GitHub com cache e falha do GitHub sem quebrar a página.
- Testes de tela: filtros, busca, seções, ações de copiar, painel com criar, editar, reordenar e categorias, nome personalizado no menu e no título.
- Navegador: visitante e membro, 360 e 1280, claro e escuro.
