import { expect, it } from "vitest";
import { githubImage, pushedText, starsText, verificationPrompt } from "./shelf";

it("monta o pedido de verificação com o nome e o link do item, no texto exato", () => {
  expect(verificationPrompt({ name: "Organizador", url: "https://github.com/dono/organizador" })).toBe(
    "Quero instalar ou usar Organizador (https://github.com/dono/organizador). Antes, verifique para mim:\n" +
    "1. O que faz e se resolve o que eu preciso.\n" +
    "2. Se o projeto está ativo: última atualização, issues abertas e se o repositório foi arquivado.\n" +
    "3. Que acessos pede (arquivos, terminal, contas, chaves de API) e se algum deles é arriscado.\n" +
    "4. Quanto custa, inclusive serviços pagos que usa por trás.\n" +
    "5. Como instalar com segurança, passo a passo.\n" +
    "Se não conseguir abrir o link, me avise antes de responder.",
  );
});

it("escreve as estrelas, a data do GitHub e o endereço da imagem do repositório", () => {
  expect(starsText(1)).toBe("1 estrela");
  expect(starsText(950)).toBe("950 estrelas");
  expect(starsText(1240)).toBe("1,2 mil estrelas");
  expect(pushedText("2026-11-20T12:00:00Z")).toBe("Última atualização em 20 de nov. de 2026");
  expect(githubImage("dono/organizador")).toBe("https://opengraph.githubassets.com/1/dono/organizador");
});
