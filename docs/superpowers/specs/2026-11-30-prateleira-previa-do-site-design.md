# Prateleira: imagem de prévia do site nos itens fora do GitHub

Desenho curto, aprovado pelo Tibério em 30/nov/2026 ("Sim, cópia no Storage"). Entra na versão 2.19.0, no mesmo PR do cadastro em duas etapas e das correções da 2.18.0.

## Intenção

Na Prateleira, o item do GitHub mostra a prévia do repositório; o item de outro site fica sem imagem (Google Flow e Kie.ai na Prateleira do Tibério). Ele quer que esses itens também tenham imagem, puxada da imagem de compartilhamento (Open Graph) do próprio site.

## Objetivos

- Para item cujo link não é um repositório do GitHub, a imagem do cartão passa a ser a `og:image` do site (ou `og:image:secure_url`, ou `twitter:image` quando não houver a primeira), no mesmo quadro 2:1 de hoje, na página do membro, na do visitante e no HTML da Edge `portal`.
- A imagem é uma cópia guardada no bucket público `icarus-brand` (prefixo `shelf/`), servida pelo Storage que a CSP já libera. A CSP não muda e o navegador do visitante não pede nada ao site do item.
- A consulta roda na Edge `shelf`, pelo mesmo disparo de hoje (visita à página com algo vencido), no máximo uma vez por dia por item; falha passageira tenta de novo em 1 h; site sem imagem fica sem imagem até a consulta seguinte.
- Trocar o link do item tira a imagem na hora; excluir o item ou trocar a imagem não deixa arquivo órfão no bucket (a limpeza pode acontecer na rodada seguinte da Edge).

## Não objetivos

- Envio manual de imagem pelo admin; recorte; imagem para item do GitHub (continua a do GitHub).
- Mudar a imagem de compartilhamento da página da Prateleira.

## Antiobjetivos

- O servidor virar porta para a rede interna (SSRF): só `https`, porta padrão, host com nome (nada de IP literal, `localhost`, `.local`, `.internal` ou sem ponto), no máximo 3 redirecionamentos e cada um conferido de novo, sem usuário e senha no endereço.
- Arquivo grande ou falso no bucket: imagem de até 1 MB, PNG, JPEG, WebP ou GIF com a assinatura do arquivo conferida, no máximo 4096 px de cada lado.
- Página lenta ou dependente do site: nada disso acontece na visita; a página abre com o que está guardado.
- Gastar a Edge à toa: só lê o começo do HTML (até 512 KB), 5 s por pedido, e o limite de rodadas e de itens por rodada de hoje continua valendo.

## Abordagens

- **Escolhida: cópia no Storage** (decisão do Tibério). CSP fechada, privacidade do visitante, imagem que não quebra quando o site bloqueia uso externo.
- Descartada: guardar só o endereço e carregar do site. Exigiria `img-src https:` na CSP, entregaria o IP do visitante a cada site e quebraria com bloqueio de uso externo.

## Escolhas minhas

- Migration nova `202611300003_shelf_preview.sql` (a 2.18.0 já foi publicada), com o caminho da imagem e a data da consulta no item; o DTO público ganha o caminho da imagem.
- A chave `github_due` do DTO continua com esse nome (o frontend publicado depende dela) e passa a cobrir também as prévias vencidas.
- Versão 2.19.0, por ser recurso novo.

## Deixado para quem constrói

- Se a prévia usa o mesmo claim e save do GitHub ou um par próprio de RPCs (sempre só `service_role`, com a trava de "o link ainda é o mesmo" no save).
- Nome exato do arquivo no bucket e como a limpeza de órfãos acontece.
- Quantos itens de prévia por rodada, respeitando o tempo de execução da Edge.

## Verificação

- Testes de banco: colunas, DTO com o caminho só de item publicado, claim e save só de `service_role`, troca de link limpando a imagem, save atrasado sem gravar por cima.
- Testes da Edge: leitura de `og:image` (property e name, aspas simples e duplas, caminho relativo, `twitter:image`), cada bloqueio de SSRF, tamanho, tipo e assinatura, redirecionamento, prazo, envio ao bucket e limpeza.
- Testes de tela e da Edge `portal`: cartão com a imagem do Storage; item do GitHub igual a hoje.
- Navegador: a Prateleira com um item fora do GitHub mostrando a prévia, a 360 e 1280 px.
