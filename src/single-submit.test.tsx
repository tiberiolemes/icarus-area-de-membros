import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Action, Field, Form, useSingleSubmit } from "./ui";

// Relógio do guarda controlado pelo teste: "300 ms depois" sem esperar de verdade.
let now = 1_000_000;
beforeEach(() => {
  now = 1_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

function deferred() {
  let resolve!: (value?: unknown) => void, reject!: (error: Error) => void;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

it("guarda: dois disparos no mesmo frame rodam uma vez, e o de 300 ms depois de um sucesso rápido é ignorado até 1 s", async () => {
  const task = vi.fn(async () => {});
  const { result } = renderHook(() => useSingleSubmit());
  await act(async () => {
    void result.current.run(task);
    void result.current.run(task);
  });
  expect(task).toHaveBeenCalledTimes(1);
  now += 300;
  await act(async () => { await result.current.run(task); });
  expect(task).toHaveBeenCalledTimes(1);
  expect(result.current.locked()).toBe(true);
  now += 701;
  expect(result.current.locked()).toBe(false);
  await act(async () => { await result.current.run(task); });
  expect(task).toHaveBeenCalledTimes(2);
});

it("guarda: erro libera na hora, e uma tarefa que devolve false (erro já mostrado) também", async () => {
  const { result } = renderHook(() => useSingleSubmit());
  const failing = vi.fn(async () => { throw new Error("Falha."); });
  await act(async () => { await expect(result.current.run(failing)).rejects.toThrow("Falha."); });
  expect(result.current.locked()).toBe(false);
  const refused = vi.fn(async () => false);
  await act(async () => { await result.current.run(refused); });
  await act(async () => { await result.current.run(refused); });
  expect(refused).toHaveBeenCalledTimes(2);
});

it("Action: clique duplo no mesmo frame grava uma vez, desabilita com o rótulo de andamento e ignora o clique 300 ms depois do sucesso", async () => {
  const pending = deferred();
  const run = vi.fn(() => pending.promise);
  render(<Action run={run}>Salvar</Action>);
  const button = screen.getByRole("button", { name: "Salvar" });
  act(() => {
    button.click();
    button.click();
  });
  expect(run).toHaveBeenCalledTimes(1);
  expect(button).toBeDisabled();
  expect(button).toHaveTextContent("Aguarde…");
  await act(async () => pending.resolve());
  expect(button).toBeEnabled();
  expect(button).toHaveTextContent("Salvar");
  now += 300;
  fireEvent.click(button);
  expect(run).toHaveBeenCalledTimes(1);
  now += 1000;
  await act(async () => { fireEvent.click(button); });
  expect(run).toHaveBeenCalledTimes(2);
});

it("Action: erro aparece e libera nova tentativa na hora", async () => {
  const run = vi.fn().mockRejectedValueOnce(new Error("Tente novamente.")).mockResolvedValueOnce(undefined);
  render(<Action run={run}>Salvar</Action>);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Salvar" })); });
  expect(screen.getByRole("alert")).toHaveTextContent("Tente novamente.");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Salvar" })); });
  expect(run).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alert")).toBeNull();
});

it("Action: aceita classe, rótulos e ícone do lugar; keepFocus usa aria-disabled e mantém o foco; bare dispensa o contêiner", async () => {
  const pending = deferred();
  const run = vi.fn(() => pending.promise);
  const { container } = render(
    <Action bare keepFocus type="button" className="notification-switch" role="switch" aria-checked={false}
      aria-label="Mostrar como depoimento" title="Depoimento" busyLabel={<span data-testid="busy" />} run={run}>
      <span aria-hidden="true" />
    </Action>,
  );
  const toggle = screen.getByRole("switch", { name: "Mostrar como depoimento" });
  expect(container.querySelector(".action")).toBeNull();
  expect(toggle).toHaveClass("notification-switch");
  expect(toggle).toHaveAttribute("title", "Depoimento");
  toggle.focus();
  act(() => {
    toggle.click();
    toggle.click();
  });
  expect(run).toHaveBeenCalledTimes(1);
  expect(toggle).toBeEnabled();
  expect(toggle).toHaveAttribute("aria-disabled", "true");
  expect(toggle).toHaveAttribute("aria-busy", "true");
  expect(toggle).toHaveFocus();
  expect(screen.getByTestId("busy")).toBeInTheDocument();
  await act(async () => pending.resolve());
  expect(toggle).not.toHaveAttribute("aria-disabled");
  expect(toggle).not.toHaveAttribute("aria-busy");
});

it("Action: aria-disabled vindo de quem chama também bloqueia o clique", () => {
  const run = vi.fn(async () => {});
  render(<Action keepFocus aria-disabled run={run}>Favoritar</Action>);
  fireEvent.click(screen.getByRole("button", { name: "Favoritar" }));
  expect(run).not.toHaveBeenCalled();
});

it("Form: envio duplo grava uma vez, e o clique 300 ms depois do sucesso não grava nem acusa o campo que o envio limpou", async () => {
  const onSave = vi.fn(async (_data: FormData, form: HTMLFormElement) => { form.reset(); });
  render(<Form onSave={onSave}><Field label="Nome"><input name="nome" required /></Field></Form>);
  fireEvent.change(screen.getByRole("textbox", { name: "Nome" }), { target: { value: "Ana" } });
  const submit = screen.getByRole("button", { name: "Salvar" });
  await act(async () => {
    submit.click();
    submit.click();
  });
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(await screen.findByText("Salvo com sucesso.")).toBeVisible();
  now += 300;
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("alert")).toBeNull();
  now += 1000;
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Confira os campos indicados antes de enviar.");
});

it("Form: erro do servidor libera nova tentativa na hora", async () => {
  const onSave = vi.fn().mockRejectedValueOnce(new Error("Falha temporária.")).mockResolvedValueOnce(undefined);
  render(<Form onSave={onSave}><Field label="Nome"><input name="nome" defaultValue="Ana" /></Field></Form>);
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Falha temporária.");
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByText("Salvo com sucesso.")).toBeVisible();
  expect(onSave).toHaveBeenCalledTimes(2);
});

// Teste-guarda: a regra vale para quem vier depois. Gravação por clique passa por Form ou Action (src/ui.tsx).
const sources = import.meta.glob<string>(["./**/*.tsx", "!./**/*.test.tsx", "!./ui.tsx"], { query: "?raw", import: "default", eager: true });
const write = /(?<![\w$])(?:rpc|edge|mutate|mutateAsync|fetch|invoke)\s*[<(]/;

/** Corpo de um handler inline: do `{` depois de `onClick=` até o `}` que fecha, contando chaves. */
function handlerBody(text: string, start: number) {
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    if (text[index] === "{") depth++;
    else if (text[index] === "}" && --depth === 0) return text.slice(start, index + 1);
  }
  return text.slice(start);
}

// Exceções legítimas, por arquivo: a função assíncrona local que o handler pode chamar e o motivo.
const exceptions: Record<string, Record<string, string>> = {
  "pages/admin-integrations.tsx": { copy: "copia para a área de transferência local; não grava no servidor" },
  "lesson-video-controls.tsx": { attempt: "liga e desliga o Picture-in-Picture do vídeo; não grava no servidor" },
  "pages/notifications.tsx": { markRead: "link que marca como lida e navega: continua link, com a trava isMutating, e o sucesso tira o link da tela" },
};

/**
 * Acusa, com arquivo e linha: handler inline assíncrono, handler assíncrono passado por nome, handler que chama
 * uma função assíncrona do mesmo arquivo e handler que chama rpc, edge, mutate, fetch ou invoke direto.
 */
function violations(files: Record<string, string>) {
  const found: string[] = [];
  for (const [path, text] of Object.entries(files)) {
    const file = path.slice(2);
    const line = (index: number) => `${file}:${text.slice(0, index).split("\n").length}`;
    const allowed = exceptions[file] ?? {};
    const asyncNames = [...text.matchAll(/async function (\w+)|(?:const|let) (\w+) = (?:useCallback\()?async\b/g)]
      .map((match) => match[1] ?? match[2]).filter((name) => !Object.hasOwn(allowed, name));
    for (const match of text.matchAll(/\bon(Click|Submit)=\{/g)) {
      const handler = `on${match[1]}`;
      const inner = handlerBody(text, match.index + match[0].length - 1).slice(1, -1).trim();
      const called = asyncNames.find((name) => new RegExp(`(?<![\\w$.])${name}\\s*\\(`).test(inner));
      if (/^async\b/.test(inner)) found.push(`${line(match.index)} ${handler} assíncrono inline`);
      else if (asyncNames.includes(inner)) found.push(`${line(match.index)} ${handler} assíncrono por nome (${inner})`);
      else if (called) found.push(`${line(match.index)} ${handler} chama função assíncrona do arquivo (${called})`);
      else if (write.test(inner)) found.push(`${line(match.index)} gravação dentro de ${handler} inline`);
    }
  }
  return found;
}

it("teste-guarda: nenhum clique ou envio grava fora de Form e Action", () => {
  expect(Object.keys(sources).length).toBeGreaterThan(50);
  expect(violations(sources)).toEqual([]);
});

it("teste-guarda acusa handler assíncrono por nome e handler que chama função assíncrona do arquivo, como na base ea52310", () => {
  // Trechos da base ea52310 que gravavam fora de Action: src/pages/admin-course-cover.tsx:119 e src/upload.tsx:284.
  const base = {
    "./pages/admin-course-cover.tsx": `async function save() { await rpc("app_admin_course_cover_focus", {}); }
<button type="button" className="primary" disabled={busy || !dirty} onClick={save}>Salvar foco</button>`,
    "./upload.tsx": `async function upload(selected: File) { await sendFile(selected); }
<button type="button" onClick={() => picked.current && void upload(picked.current)}>Salvar foto</button>`,
    "./submit.tsx": `const send = async (event: FormEvent) => { event.preventDefault(); };
<form onSubmit={(event) => void send(event)} />`,
    // Usos legítimos: função comum por nome, leitura, e a assíncrona entregue à Action.
    "./ok.tsx": `function close() {}
const refresh = async () => {};
<button onClick={close} /><button onClick={() => void query.refetch()} /><Action run={refresh}>Atualizar</Action>`,
  };
  expect(violations(base)).toEqual([
    "pages/admin-course-cover.tsx:2 onClick assíncrono por nome (save)",
    "upload.tsx:2 onClick chama função assíncrona do arquivo (upload)",
    "submit.tsx:2 onSubmit chama função assíncrona do arquivo (send)",
  ]);
});

it("Form: uma errorKey nova apaga o aviso do último envio; a mesma chave o mantém", async () => {
  const onSave = vi.fn().mockRejectedValue(new Error("Falha temporária."));
  const form = (key: number) => <Form onSave={onSave} errorKey={key}><Field label="Nome"><input name="nome" defaultValue="Ana" /></Field></Form>;
  const { rerender } = render(form(1));
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Falha temporária.");
  rerender(form(1));
  expect(screen.getByRole("alert")).toHaveTextContent("Falha temporária.");
  rerender(form(2));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue("Ana");
});
