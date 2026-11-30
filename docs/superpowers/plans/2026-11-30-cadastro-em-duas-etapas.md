# Criar conta em duas etapas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tela `/cadastro` passa a ter duas etapas curtas ("Seus dados" e "Sua senha") no mesmo formulário, e a versão 2.18.1 sai com isso e as correções da 2.18.0 já commitadas neste branch.

**Architecture:** O modo `register` de `src/pages/access.tsx` continua sendo um `Form` só; as duas etapas ficam montadas e a de fora de vista recebe `hidden`. Um estado local `step` (1 ou 2), espelhado no estado do histórico para o voltar do navegador, decide o que aparece; o `Captcha` só monta na etapa 2.

**Tech Stack:** React 19, TypeScript, React Router, Vitest + Testing Library, Supabase Auth (`auth.signUp`).

**Spec:** `docs/superpowers/specs/2026-11-30-cadastro-em-duas-etapas-design.md`

## Global Constraints

- Campos, regras, textos de erro do servidor, Turnstile, AJAX e proteção de clique duplo não mudam; as outras telas de acesso não mudam.
- Textos exatos: "Etapa 1 de 2" e "Etapa 2 de 2"; subtítulos "Seus dados" e "Sua senha"; botões "Continuar", "Voltar" e "Criar conta"; rótulo "Telefone (opcional)"; na etapa 1, "Já tem conta?" seguido do link "Entrar" (no lugar do "Voltar para entrar" do modo `register`); o título da página continua "Crie sua conta".
- Etapa 1: Nome completo e Telefone (opcional) na mesma linha quando o formulário tem largura para dois campos de pelo menos 200 px (consulta de contêiner no formulário, não na janela), um embaixo do outro abaixo disso; Email abaixo. Etapa 2: Senha, aceite dos Termos e da Política, marketing (opcional), Turnstile, Criar conta, Voltar.
- Dica da senha no cadastro, exata: "12 ou mais caracteres, com maiúscula, minúscula, número e símbolo." (no lugar de "Use pelo menos 12 caracteres, com letras e números. A política do servidor também será verificada."). As outras telas com senha não mudam.
- Espaçamento vertical entre os campos do cadastro menor que o de hoje, só no formulário de cadastro, com os tokens do DS.
- DS Icarus: Inter, tokens `--stitch-*`, alvo de 44 px, campo de 16 px, foco de 2 px afastado 3 px, 360 px sem rolagem horizontal, claro e escuro. Português, sem travessão como separador, sentence case.
- Vale nos cinco layouts e no Clássico; a demo responde igual.

## Review Focus

1. Enter num campo da etapa 1 age como **Continuar** (valida e avança), nunca envia o cadastro pela metade (teste na Task 1).
2. Erro de senha fraca do servidor na etapa 2 fica na etapa 2, com o aviso, sem apagar o resto (teste na Task 1).
3. Cadastro fechado ou documentos legais não publicados: aparece só o aviso de hoje, sem etapas (teste na Task 1).
4. O indicador e a troca de etapa chegam ao leitor de tela: o foco vai ao subtítulo da etapa nova (teste na Task 1).
5. Altura medida no navegador: cada etapa sem rolar a 1280 × 800 nos cinco layouts e a altura a 360 × 780 registrada (Task 1, navegador).

---

### Task 1: Cadastro em duas etapas

**Files:**
- Modify: `src/pages/access.tsx` (modo `register` do formulário de acesso), o CSS das telas de acesso onde o indicador couber (`src/access-layout.css` ou o arquivo que estiliza `.access-links` e `.login-signup`), `src/pages/help-articles-member.ts` (seção "Criar a sua conta"), `demo/` só se a demo simular o cadastro de um jeito que as etapas quebrem
- Test: `src/signup-steps.test.tsx` (novo; molde dos testes de acesso que já renderizam `/cadastro`, achados com `grep -rln "Crie sua conta" src`)

**Interfaces:**
- Consumes: `Form`, `Field`, `CheckField`, `Password`, `Captcha`, `captchaToken`, `resetCaptcha`, `Heading`, `AccessFrame` e o `context` de `app_public_context` já usados em `access.tsx`.
- Produces: nada usado por outra tarefa além do comportamento da tela.

- [ ] **Step 1: Testes que falham** em `src/signup-steps.test.tsx`, com o contexto `registration_enabled: true`, `legal_ready: true` e uma versão legal:
  - "etapa 1 pede nome, email e telefone e só avança com eles válidos": "Etapa 1 de 2" e "Seus dados" visíveis; "Nome completo", "Email" e "Telefone (opcional)" visíveis e o campo "Senha" não visível; **Continuar** vazio ou com email `x` mantém "Etapa 1 de 2"; com nome e `ana@exemplo.com`, aparece "Etapa 2 de 2" e o foco fica em "Sua senha".
  - "Enter na etapa 1 age como Continuar": Enter no email válido avança e `auth.signUp` não é chamado.
  - "Voltar e o voltar do navegador preservam o que foi digitado": depois de avançar, **Voltar** mostra a etapa 1 com os valores; avançar de novo e `history.back()` também.
  - "o Turnstile só aparece na etapa 2": o elemento do `Captcha` não existe na etapa 1 e existe na etapa 2.
  - "Criar conta envia todos os campos": `auth.signUp` recebe `email`, `password` e `options.data` com `full_name`, `phone`, `legal_version_ids` e `marketing_opt_in`, e `captchaToken`, como hoje; a etapa 2 tem um `input` com `autocomplete="username"` e o email digitado.
  - "erro de email volta à etapa 1": `auth.signUp` recusando com `code: "email_address_invalid"` mostra "Etapa 1 de 2" com o aviso; recusando com `code: "weak_password"`, fica em "Etapa 2 de 2" com o aviso e o nome e o email preservados.
  - "cadastro fechado mostra só o aviso": com `registration_enabled: false`, nenhum "Etapa 1 de 2".
  - "dica da senha curta": na etapa 2, o texto "12 ou mais caracteres, com maiúscula, minúscula, número e símbolo." ligado ao campo Senha (`aria-describedby`), e nenhum "A política do servidor também será verificada.".
  - "nome e telefone na mesma linha": o Nome completo e o Telefone (opcional) ficam num mesmo grupo (`div` com uma classe própria) antes do Email, na ordem do DOM.
- [ ] **Step 2: Rodar `npx vitest run src/signup-steps.test.tsx` e ver falhar.**
- [ ] **Step 3: Implementar** as etapas no modo `register` de `src/pages/access.tsx`, o indicador com uma barra de duas partes nos tokens do DS, e o passo da ajuda ("Preencha **Nome completo** e **Email** e clique em **Continuar**. O **Telefone** é opcional." e o restante dos passos na ordem nova, com **Voltar**).
- [ ] **Step 4: Rodar `npx vitest run src/signup-steps.test.tsx` e os testes de acesso existentes (os arquivos que citam "Crie sua conta" e `src/help-content.test.ts`), depois `npm test` e `npm run typecheck`.** Expected: PASS.
- [ ] **Step 5: Navegador (demo).** `/#/cadastro` nos cinco layouts (estado `installation.access_screen` da demo), etapas 1 e 2 a 360 × 780 e 1280 × 800, claro e escuro: altura do documento por etapa registrada (antes e depois), nome e telefone lado a lado onde o formulário tem largura para isso (Moderno, Flutuante e Tela cheia a 1280) e um embaixo do outro na coluna de 30% da Tela dividida e a 360, sem rolagem horizontal, foco visível em Continuar, Voltar e Criar conta. Expected: cada etapa sem rolar a 1280 × 800.
- [ ] **Step 6: Commit** `feat: criar conta em duas etapas`.

### Task 2: Versão 2.18.1, verificação e PR

**Files:** `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/operations.md` (só se citar a versão na tabela de atualização)

- [ ] **Step 1:** `CHANGELOG.md` "2.18.1 · 2026-11-30": criar conta em duas etapas; limite de envio de arquivos com a frase de limite (Plataforma e marca e Tela de acesso); recusa ao excluir categoria da Prateleira que continua visível. Atualização: publicar a Edge `upload` desta revisão e o frontend; sem migration.
- [ ] **Step 2:** `npm version 2.18.1 --no-git-tag-version`.
- [ ] **Step 3:** `npm run typecheck`, `npm test`, `node scripts/test-integrations.mjs`, `node --test scripts/clean-install.test.mjs scripts/local.test.mjs`, `npm run build`, `npm run build:demo`, todos com saída 0.
- [ ] **Step 4:** revisão final do branch, uma onda de correção, PR sem merge.
