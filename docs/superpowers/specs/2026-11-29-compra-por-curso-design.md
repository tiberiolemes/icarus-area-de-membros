# Compra por curso e plano fora da lista

Desenho aprovado pelo Tibério em 29/nov/2026, depois da pergunta "hoje se eu quiser vender um curso específico, sem ser por assinatura da área de membros, é possível?".

## Intenção

O Icarus já vende um curso avulso: um plano com o nome do curso, e o curso com **Quem pode acessar** em **Planos selecionados**. Faltam duas peças para isso funcionar como venda. O aluno que abre um curso bloqueado não vê o plano que o libera, só um link para a lista de todos os planos. E o plano avulso aparece misturado aos planos da assinatura.

## Objetivos

- O curso ou módulo bloqueado mostra os planos que o liberam, com nome, preço e **Comprar**, que leva direto ao pagamento daquele plano.
- O plano ganha **Mostrar na lista de planos** (ligado por padrão). Desligado, ele sai da página de planos e do checkout geral, mas continua vendável pelo link `/checkout?plano=<endereço>` e pelo **Comprar** do curso ou módulo que ele libera.

## Não objetivos

- Cobrança recorrente, acesso vitalício, cupom, página de vendas própria do curso.
- Mudar a regra de acesso (`entitled`, `course_access`, `lesson_access`).

## Antiobjetivos

- Expor plano inativo ou permitir comprá-lo.
- Listar plano fora da lista em qualquer lugar além do curso ou módulo que ele libera e do link direto.
- Mostrar botão de compra para quem já tem acesso ou para a equipe.

## Como funciona

- **Um plano libera o curso:** um botão **Comprar este curso**, com o preço.
- **Vários planos:** um item por plano (nome, preço e **Comprar**), do mais barato ao mais caro.
- **Curso em Membros com assinatura ativa:** nada muda; continua **Ver planos disponíveis**, porque qualquer plano serve.
- **Módulo com planos próprios:** o mesmo tratamento, com os planos do módulo.
- **Nenhum plano ativo libera:** o aviso de acesso restrito continua sem botão de compra.
- **Plano fora da lista:** o editor do plano tem **Mostrar na lista de planos**. Fora da lista, o plano continua ativo para o link e para o curso; inativo, não é vendido em lugar nenhum.

## Restrições

- Migration nova com `begin;` e `commit;` em linhas próprias, funções recriadas da última definição, revoke e grant mínimos, testes SQL.
- DS Icarus, 44 px, 360 px, dois temas, AJAX, ajuda e tour com a tela, demo respondendo igual, sem travessão como separador.

## Abordagens

- **Escolhida:** coluna `listed` em `plans` e os planos que liberam o item calculados no servidor junto do curso e do módulo, só os ativos. Um caminho só para listar e para comprar; a lista geral filtra por `listed`.
- Descartada: plano oculto só no frontend. O checkout geral e a lista continuariam entregando o plano a quem chamasse a RPC.
- Descartada: preço do curso no próprio curso. Duplicaria o que o plano já faz (preço, parcelas, período de acesso, pedido, cortesia).
