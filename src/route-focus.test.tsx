import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useSearchParams } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { RouteFocus } from "./ui";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function renderDelayedHeading() {
  const scroll = vi.fn();
  vi.stubGlobal("scrollTo", scroll);
  function Fixture() {
    const [ready, setReady] = useState(false);
    return (
      <MemoryRouter>
        <button onClick={() => setReady(true)}>Concluir carregamento</button>
        <input aria-label="Outro controle" />
        <main id="main">
          <RouteFocus />
          <Routes>
            <Route path="/" element={<><h1 tabIndex={-1}>Histórico</h1><Link to="/aula">Abrir aula</Link></>} />
            <Route path="/aula" element={ready ? <h1 tabIndex={-1}>Aula carregada</h1> : <p>Carregando aula</p>} />
          </Routes>
        </main>
      </MemoryRouter>
    );
  }
  render(<Fixture />);
  fireEvent.click(screen.getByRole("link", { name: "Abrir aula" }));
  expect(screen.getByText("Carregando aula")).toBeVisible();
  scroll.mockClear();
  return scroll;
}

it("foca o H1 que monta depois da navegação sem restaurar a rolagem novamente", async () => {
  const scroll = renderDelayedHeading();
  fireEvent.click(screen.getByRole("button", { name: "Concluir carregamento" }));
  await waitFor(() => expect(screen.getByRole("heading", { name: "Aula carregada" })).toHaveFocus());
  expect(scroll).not.toHaveBeenCalled();
});

it("abandona o foco tardio se a pessoa já seguiu para outro controle", async () => {
  renderDelayedHeading();
  const input = screen.getByRole("textbox", { name: "Outro controle" });
  input.focus();
  fireEvent.change(input, { target: { value: "Continuo escrevendo" } });
  fireEvent.click(screen.getByRole("button", { name: "Concluir carregamento" }));
  expect(await screen.findByRole("heading", { name: "Aula carregada" })).toBeVisible();
  expect(input).toHaveFocus();
  expect(input).toHaveValue("Continuo escrevendo");
});

it("dá a cada tela o título do H1 com o nome da instalação", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  render(
    <MemoryRouter>
      <main id="main">
        <RouteFocus name="Escola Demo" />
        <Routes>
          <Route path="/" element={<><h1 tabIndex={-1}>Entre na sua área</h1><Link to="/cadastro">Criar conta</Link></>} />
          <Route path="/cadastro" element={<h1 tabIndex={-1}>Crie sua conta</h1>} />
        </Routes>
      </main>
    </MemoryRouter>,
  );
  await waitFor(() => expect(document.title).toBe("Entre na sua área · Escola Demo"));
  fireEvent.click(screen.getByRole("link", { name: "Criar conta" }));
  await waitFor(() => expect(document.title).toBe("Crie sua conta · Escola Demo"));
  expect(screen.getByRole("heading", { name: "Crie sua conta" })).toHaveFocus();
});

it("atualiza o título quando o nome da instalação chega depois da primeira tela", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  const page = (name?: string) => (
    <MemoryRouter>
      <main id="main">
        <RouteFocus name={name} />
        <h1 tabIndex={-1}>Entre na sua área</h1>
      </main>
    </MemoryRouter>
  );
  const { rerender } = render(page());
  await waitFor(() => expect(document.title).toBe("Entre na sua área · Icarus"));
  rerender(page("Escola X"));
  await waitFor(() => expect(document.title).toBe("Entre na sua área · Escola X"));
});

it("mantém o foco no título quando a consulta substitui o cabeçalho provisório", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  function Fixture() {
    const [ready, setReady] = useState(false);
    return <MemoryRouter><main id="main"><RouteFocus />
      <button onClick={() => setReady(true)}>Concluir consulta</button>
      {ready ? <section><h1>Título definitivo</h1></section> : <h1 tabIndex={-1}>Abrindo registro</h1>}
    </main></MemoryRouter>;
  }
  render(<Fixture />);
  expect(screen.getByRole("heading", { name: "Abrindo registro" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Concluir consulta" }));
  await waitFor(() => expect(screen.getByRole("heading", { name: "Título definitivo" })).toHaveFocus());
  expect(document.title).toBe("Título definitivo · Icarus");
});

it("lista e caixa de filtro na mesma tela mantêm o foco no controle e a rolagem; Próxima volta ao título", async () => {
  const scroll = vi.fn();
  vi.stubGlobal("scrollTo", scroll);
  function Filters() {
    const [params, setParams] = useSearchParams();
    return <>
      <h1 tabIndex={-1}>Lista</h1>
      <select aria-label="Filtrar por tipo" value={params.get("tipo") ?? ""} onChange={(event) => setParams({ tipo: event.target.value })}>
        <option value="">Todos</option><option value="app">App</option>
      </select>
      <label><input type="checkbox" checked={params.has("gratis")} onChange={() => setParams({ gratis: "1" })} />Sem custo</label>
      <button onClick={() => setParams({ page: "2" })}>Próxima</button>
    </>;
  }
  render(<MemoryRouter><main id="main"><RouteFocus /><Filters /></main></MemoryRouter>);
  await waitFor(() => expect(screen.getByRole("heading", { name: "Lista" })).toHaveFocus());
  scroll.mockClear();
  const select = screen.getByRole("combobox", { name: "Filtrar por tipo" });
  select.focus();
  fireEvent.change(select, { target: { value: "app" } });
  await waitFor(() => expect(select).toHaveValue("app"));
  expect(select).toHaveFocus();
  const box = screen.getByRole("checkbox", { name: "Sem custo" });
  box.focus();
  fireEvent.click(box);
  await waitFor(() => expect(box).toBeChecked());
  expect(box).toHaveFocus();
  expect(scroll).not.toHaveBeenCalled();
  const next = screen.getByRole("button", { name: "Próxima" });
  next.focus();
  fireEvent.click(next);
  await waitFor(() => expect(screen.getByRole("heading", { name: "Lista" })).toHaveFocus());
  expect(scroll).toHaveBeenCalledWith(0, 0);
});
