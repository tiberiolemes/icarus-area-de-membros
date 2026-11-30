import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { RatingForm, Stars } from "./rating";
import { DraftOwner, Modal } from "./ui";

vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});

const notice = "Seu comentário pode aparecer como depoimento na página do curso, com seu primeiro nome e a inicial do sobrenome.";
const publicNotice = "Seu comentário pode aparecer como depoimento na página do curso, aberta ao público, com seu primeiro nome e a inicial do sobrenome.";

function rpcStub(response: () => Response) {
  const calls: { name: string; args: unknown }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ name: String(input).split("/rpc/")[1], args: JSON.parse(String(init?.body)) });
    return response();
  }));
  return calls;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function Controlled({ initial = 0 }) {
  const [value, setValue] = useState(initial);
  return <Stars value={value} onChange={setValue} label="Sua nota" />;
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("estrelas são um grupo de opções com nome de cada nota e mudam pelas setas, Home e End sem dar a volta", () => {
  render(<Controlled initial={3} />);
  const group = screen.getByRole("radiogroup", { name: "Sua nota" });
  expect(within(group).getAllByRole("radio").map((radio) => radio.getAttribute("aria-label")))
    .toEqual(["1 estrela", "2 estrelas", "3 estrelas", "4 estrelas", "5 estrelas"]);
  const radio = (name: string) => within(group).getByRole("radio", { name });
  expect(radio("3 estrelas")).toBeChecked();
  const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
  radio("3 estrelas").focus();
  press("ArrowRight");
  expect(radio("4 estrelas")).toBeChecked();
  expect(radio("4 estrelas")).toHaveFocus();
  press("ArrowUp");
  press("ArrowRight");
  expect(radio("5 estrelas")).toBeChecked();
  expect(radio("5 estrelas")).toHaveFocus();
  press("Home");
  press("ArrowLeft");
  expect(radio("1 estrela")).toBeChecked();
  expect(radio("1 estrela")).toHaveFocus();
  press("End");
  press("ArrowDown");
  expect(radio("4 estrelas")).toBeChecked();
  fireEvent.click(radio("2 estrelas"));
  expect(radio("2 estrelas")).toBeChecked();
  expect(within(group).getAllByRole("radio").filter((item) => (item as HTMLInputElement).checked)).toHaveLength(1);
});

it("sem onChange mostra só a nota com o rótulo, e desabilitada não deixa escolher", () => {
  render(<><Stars value={4} label="Nota 4 de 5" /><Stars value={2} onChange={() => {}} label="Sua nota" disabled /></>);
  expect(screen.getByRole("img", { name: "Nota 4 de 5" })).toBeInTheDocument();
  expect(within(screen.getByRole("img", { name: "Nota 4 de 5" })).queryByRole("radio")).toBeNull();
  for (const radio of within(screen.getByRole("radiogroup", { name: "Sua nota" })).getAllByRole("radio")) expect(radio).toBeDisabled();
});

it("Enviar avaliação fica desabilitado sem estrelas; o clique duplo grava uma vez e o formulário dá lugar ao sucesso", async () => {
  const calls = rpcStub(() => json({ id: "r1", target: "lesson", stars: 4, comment: "Muito bom", featured: false, first: true }));
  const onSaved = vi.fn();
  render(<RatingForm target="lesson" id="aula-1" onSaved={onSaved} />);
  const submit = screen.getByRole("button", { name: "Enviar avaliação" });
  expect(submit).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Pular" })).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "4 estrelas" }));
  expect(submit).toBeEnabled();
  const comment = screen.getByRole("textbox", { name: "Comentário (opcional)" });
  expect(comment).toHaveAttribute("maxlength", "2000");
  fireEvent.change(comment, { target: { value: "  Muito bom  " } });
  expect(comment).toHaveAccessibleDescription("13/2.000 caracteres.");
  fireEvent.click(submit);
  fireEvent.click(submit);
  const sent = await screen.findByRole("status");
  expect(sent).toHaveTextContent("Sua avaliação foi enviada.");
  await waitFor(() => expect(sent).toHaveFocus());
  // O segundo clique de um clique duplo que cai no botão novo não reabre o formulário.
  fireEvent.click(screen.getByRole("button", { name: "Editar avaliação" }));
  expect(screen.getByRole("status")).toHaveTextContent("Sua avaliação foi enviada.");
  expect(calls).toEqual([{ name: "app_rate", args: { p_target: "lesson", p_id: "aula-1", p_stars: 4, p_comment: "Muito bom" } }]);
  expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ stars: 4, comment: "Muito bom", first: true }));
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("radiogroup")).toBeNull();
  expect(screen.queryByRole("button", { name: "Enviar avaliação" })).toBeNull();
  expect(screen.getByRole("img", { name: "Nota 4 de 5" })).toBeVisible();
  expect(screen.getByText("Muito bom")).toBeVisible();
});

it("quem já avaliou vê o resumo com Editar avaliação, que reabre o formulário preenchido", async () => {
  const calls = rpcStub(() => json({ id: "r1", target: "lesson", stars: 5, comment: "Excelente", featured: false, first: false }));
  render(<RatingForm target="lesson" id="aula-1" initial={{ stars: 3, comment: "Bom exemplo" }} />);
  expect(screen.getByText("Sua avaliação")).toBeVisible();
  expect(screen.queryByText("Sua avaliação foi enviada.")).toBeNull();
  expect(screen.getByRole("img", { name: "Nota 3 de 5" })).toBeVisible();
  expect(screen.getByText("Bom exemplo")).toBeVisible();
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Editar avaliação" }));
  expect(screen.getByRole("radio", { name: "3 estrelas" })).toBeChecked();
  await waitFor(() => expect(screen.getByRole("radio", { name: "3 estrelas" })).toHaveFocus());
  const comment = screen.getByRole("textbox", { name: "Comentário (opcional)" });
  expect(comment).toHaveValue("Bom exemplo");
  fireEvent.click(screen.getByRole("radio", { name: "5 estrelas" }));
  fireEvent.change(comment, { target: { value: "Excelente" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar avaliação" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Sua avaliação foi enviada.");
  expect(screen.getByRole("img", { name: "Nota 5 de 5" })).toBeVisible();
  expect(screen.getByText("Excelente")).toBeVisible();
  expect(calls).toHaveLength(1);
});

it("Cancelar, só na edição, volta ao resumo com a avaliação salva sem gravar e descarta o rascunho", async () => {
  localStorage.clear();
  const calls = rpcStub(() => json({}));
  render(<MemoryRouter initialEntries={["/app/cursos/curso/modulo/aula"]}><DraftOwner.Provider value="aluno">
    <RatingForm target="lesson" id="aula-1" initial={{ stars: 3, comment: "Bom exemplo" }} />
  </DraftOwner.Provider></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Editar avaliação" }));
  fireEvent.click(screen.getByRole("radio", { name: "1 estrela" }));
  fireEvent.input(screen.getByRole("textbox", { name: "Comentário (opcional)" }), { target: { value: "Texto que não vai" } });
  await waitFor(() => expect(Object.keys(localStorage).some((key) => key.startsWith("icarus:draft:aluno:"))).toBe(true));
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(screen.getByText("Sua avaliação")).toBeVisible();
  expect(screen.getByRole("img", { name: "Nota 3 de 5" })).toBeVisible();
  expect(screen.getByText("Bom exemplo")).toBeVisible();
  expect(screen.queryByRole("textbox")).toBeNull();
  await waitFor(() => expect(screen.getByRole("button", { name: "Editar avaliação" })).toHaveFocus());
  expect(Object.keys(localStorage).some((key) => key.startsWith("icarus:draft:aluno:"))).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Editar avaliação" }));
  expect(screen.getByRole("radio", { name: "3 estrelas" })).toBeChecked();
  expect(screen.getByRole("textbox", { name: "Comentário (opcional)" })).toHaveValue("Bom exemplo");
  expect(screen.queryByRole("button", { name: "Recuperar rascunho" })).toBeNull();
  expect(calls).toEqual([]);
  localStorage.clear();
});

it("sem avaliação anterior e no diálogo, o formulário não tem Cancelar", () => {
  render(<><RatingForm target="lesson" id="aula-1" /><RatingForm target="course" id="curso-1" initial={{ stars: 2, comment: "" }} inDialog /></>);
  expect(screen.getAllByRole("button", { name: "Enviar avaliação" })).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
});

it("no diálogo, o sucesso aparece no lugar do formulário com Fechar, que fecha o diálogo", async () => {
  rpcStub(() => json({ id: "r1", target: "course", stars: 4, comment: "", featured: false, first: true }));
  function Dialog() {
    const [open, setOpen] = useState(true);
    return <Modal title="Avaliação do curso" open={open} onOpenChange={setOpen} trigger={null}>
      <RatingForm target="course" id="curso-1" initial={{ stars: 2, comment: "" }} inDialog />
    </Modal>;
  }
  render(<Dialog />);
  const dialog = screen.getByRole("dialog", { name: "Avaliação do curso" });
  // No diálogo, quem já avaliou abre direto no formulário preenchido.
  expect(within(dialog).getByRole("radio", { name: "2 estrelas" })).toBeChecked();
  fireEvent.click(within(dialog).getByRole("radio", { name: "4 estrelas" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Enviar avaliação" }));
  expect(await within(dialog).findByRole("status")).toHaveTextContent("Sua avaliação foi enviada.");
  expect(within(dialog).queryByRole("textbox")).toBeNull();
  expect(within(dialog).queryByRole("button", { name: "Editar avaliação" })).toBeNull();
  // O X continua, e o botão Fechar do sucesso fecha também.
  expect(within(dialog).getAllByRole("button", { name: "Fechar" })).toHaveLength(2);
  // O segundo clique de um clique duplo em Enviar, que cai no Fechar, não some com o sucesso.
  fireEvent.click(within(dialog).getByText("Fechar", { selector: "button" }));
  expect(screen.getByRole("dialog", { name: "Avaliação do curso" })).toBeVisible();
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1_100);
  fireEvent.click(within(dialog).getByText("Fechar", { selector: "button" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("preenche a avaliação atual, avisa do depoimento, oferece Pular e mostra a recusa do servidor", async () => {
  const calls = rpcStub(() => json({ message: "Avalie o curso a partir de 30% das aulas concluídas.", code: "P0001" }, 400));
  const onSkip = vi.fn();
  const onSaved = vi.fn();
  render(<RatingForm target="course" id="curso-1" initial={{ stars: 3, comment: "Bom curso" }} testimonialNotice inDialog
    onSkip={onSkip} onSaved={onSaved} submitLabel="Atualizar avaliação" />);
  expect(screen.getByRole("radio", { name: "3 estrelas" })).toBeChecked();
  const comment = screen.getByRole("textbox", { name: "Comentário (opcional)" });
  expect(comment).toHaveValue("Bom curso");
  expect(comment).toHaveAccessibleDescription(`9/2.000 caracteres. ${notice}`);
  fireEvent.click(screen.getByRole("button", { name: "Pular" }));
  expect(onSkip).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Atualizar avaliação" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Avalie o curso a partir de 30% das aulas concluídas.");
  expect(calls).toEqual([{ name: "app_rate", args: { p_target: "course", p_id: "curso-1", p_stars: 3, p_comment: "Bom curso" } }]);
  expect(onSaved).not.toHaveBeenCalled();
});

it("o rascunho do comentário fica com o item: o de um curso não aparece no formulário de outro na mesma tela", async () => {
  localStorage.clear();
  const mount = (id: string) => render(<MemoryRouter initialEntries={["/app/cursos"]}><DraftOwner.Provider value="aluno">
    <RatingForm target="course" id={id} />
  </DraftOwner.Provider></MemoryRouter>);
  const first = mount("curso-a");
  fireEvent.input(screen.getByRole("textbox", { name: "Comentário (opcional)" }), { target: { value: "Rascunho do curso A" } });
  await waitFor(() => expect(Object.keys(localStorage).some((key) => key.startsWith("icarus:draft:aluno:"))).toBe(true));
  first.unmount();
  const other = mount("curso-b");
  expect(screen.queryByRole("button", { name: "Recuperar rascunho" })).toBeNull();
  other.unmount();
  mount("curso-a");
  expect(await screen.findByRole("button", { name: "Recuperar rascunho" })).toBeVisible();
  localStorage.clear();
});

it("com o portal ligado, o aviso diz que a página do curso é aberta ao público; sem aviso, fica só o contador", () => {
  const view = render(<RatingForm target="course" id="curso-1" testimonialNotice="public" />);
  expect(screen.getByRole("textbox", { name: "Comentário (opcional)" })).toHaveAccessibleDescription(`0/2.000 caracteres. ${publicNotice}`);
  view.unmount();
  render(<RatingForm target="event" id="encontro-1" />);
  expect(screen.getByRole("textbox", { name: "Comentário (opcional)" })).toHaveAccessibleDescription("0/2.000 caracteres.");
});
