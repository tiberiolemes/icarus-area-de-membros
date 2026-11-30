# Criar conta em duas etapas

Desenho curto, aprovado pelo Tibério em 30/nov/2026 ("Sim, duas etapas, pode seguir"), com o acréscimo dele no mesmo dia: juntar às duas etapas os espaçamentos menores, nome e telefone lado a lado no computador e a dica da senha mais curta. Entra com as correções da 2.18.0 na versão 2.19.0 (a prévia do site nos itens da Prateleira entrou no mesmo PR).

## Intenção

A tela de criar conta ficou longa demais na altura: em membros.tiberiolemes.com.br, no layout Flutuante, o formulário tem 1.190 px numa tela de 1280 × 800 e 1.267 px no celular de 360 × 780. Seis blocos seguidos (nome, telefone, email, senha com a dica, os dois aceites e o Turnstile) assustam quem chega pelo portal para assistir uma aula. O Tibério quer uma experiência melhor e escolheu dividir em duas etapas.

## Objetivos

- **Etapa 1 de 2**, "Seus dados": **Nome completo** e **Telefone (opcional)** lado a lado quando o formulário tem largura para dois campos de pelo menos 200 px (no computador), um embaixo do outro no celular, e **Email** abaixo; com **Continuar** e o link "Já tem conta? Entrar".
- Espaçamento vertical menor entre os campos do cadastro, mantendo alvo de 44 px, campo de 16 px e o foco do DS.
- Dica da senha mais curta e fiel à regra do servidor (12 ou mais caracteres, maiúscula, minúscula, número e símbolo): "12 ou mais caracteres, com maiúscula, minúscula, número e símbolo.". Hoje ela diz só "letras e números" e acrescenta uma frase sobre a política do servidor.
- **Etapa 2 de 2**, "Sua senha": **Senha** com a dica, **Li e aceito os Termos de uso e a Política de privacidade**, **Quero receber comunicações de marketing (opcional)**, o Turnstile e **Criar conta**, com **Voltar** para a etapa 1.
- Indicador "Etapa 1 de 2" ou "Etapa 2 de 2" com uma barra de duas partes.
- Cada etapa cabe sem rolar a 1280 × 800 nos cinco layouts e chega perto disso a 360 × 780.
- Vale para os cinco layouts e o Clássico, porque o formulário é o mesmo componente.

## Não objetivos

- Mudar campos, regras, textos de erro do servidor, o Turnstile, o envio por AJAX ou a proteção de clique duplo.
- Mudar as outras telas de acesso (entrar, esqueci a senha, nova senha, confirmar email, primeira senha do convite, código).
- Guardar o rascunho entre recarregamentos.

## Antiobjetivos

- A pessoa receber um erro sobre um campo que não está na tela.
- Perder o que digitou ao voltar para a etapa 1.
- O gerenciador de senhas deixar de oferecer para salvar a senha com o email.
- O token do Turnstile vencer na etapa 1 antes de a pessoa terminar.

## Abordagens

- **Escolhida: duas etapas no mesmo formulário, com o enxugamento da tela única junto** (pedido do Tibério). Um clique a mais, cada etapa curta e mais compacta.
- Descartada sozinha: uma tela só mais enxuta. Economiza uns 200 px e ainda rola em tela de 800 px e no celular; os ajustes dela entram nas duas etapas.
- Descartada: email primeiro (estilo Google). A segunda tela continua longa, e o modelo serve mais para entrar do que para cadastrar.

## Como funciona

- Um `form` só, com as duas etapas montadas: a etapa fora de vista fica escondida (`hidden`), então o envio leva todos os campos e o que foi digitado não se perde.
- **Continuar** confere os campos da etapa 1 com a validação nativa do navegador (obrigatórios e formato do email) e só avança se estiverem válidos; o foco vai para o título da etapa 2.
- O Turnstile só é montado na etapa 2, perto do botão, para o token não vencer.
- **Voltar** e o voltar do navegador levam da etapa 2 à etapa 1 com os valores preservados; recarregar a página começa na etapa 1.
- O email também segue na etapa 2 num campo com `autocomplete="username"` (escondido) para o gerenciador de senhas associar a senha ao email.
- Erro do servidor que fala do email ou do nome devolve a pessoa à etapa 1, com o aviso; os outros erros ficam na etapa 2.

## Escolhas minhas

- "Telefone (opcional)" no rótulo, porque hoje o campo já é opcional e não diz.
- O título da página continua "Crie sua conta"; as etapas ganham um subtítulo ("Seus dados" e "Sua senha").
- O voltar do navegador usa o estado do histórico, sem parâmetro no endereço.
- Versão 2.19.0, porque a prévia do site entrou no mesmo PR.

## Deixado para quem constrói

- Desenho exato do indicador e da barra, com os tokens do DS.
- Como reconhecer que um erro do servidor é sobre o email.

## Verificação

- Testes de tela: Continuar com campo inválido não avança e mostra o erro; dados preservados ao voltar; envio com todos os campos; Turnstile só na etapa 2; erro de email volta à etapa 1; voltar do navegador; demo igual.
- Navegador: as duas etapas nos cinco layouts a 360 e 1280 px, claro e escuro, altura medida, foco visível, sem rolagem horizontal; ajuda atualizada.
