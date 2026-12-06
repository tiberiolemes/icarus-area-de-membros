import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});

import { cache } from "./api";
import { CourseEditor } from "./pages/admin";

const lesson = (id: string, section_id: string, title: string, order_index = 0) =>
  ({ id, section_id, title, slug: id, type: "text", status: "published", order_index });
let rows: Record<string, Record<string, unknown>[]>;
let calls: { name: string; body: Record<string, unknown> }[];

beforeEach(() => {
  calls = [];
  rows = {
    courses: [{ id: "c", title: "Curso editorial", slug: "editorial", status: "draft", access_mode: "members" }],
    modules: [
      { id: "m", course_id: "c", title: "Módulo com aulas soltas", slug: "soltas", status: "published", order_index: 0 },
      { id: "n", course_id: "c", title: "Módulo vazio", slug: "vazio", status: "draft", order_index: 1 },
    ],
    sections: [
      { id: "auto", module_id: "m", title: "Aulas do módulo", status: "published", order_index: -1, is_default: true },
      { id: "s", module_id: "m", title: "Prática", status: "published", order_index: 0, is_default: false },
      { id: "t", module_id: "m", title: "Revisão", status: "published", order_index: 1, is_default: false },
    ],
    lessons: [lesson("a", "auto", "Boas-vindas"), lesson("b", "s", "Exercício")],
  };
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const name = String(input).split("/").at(-1)!, body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    calls.push({ name, body });
    if (name === "app_admin_default_section") return Response.json("auto-nova");
    if (name === "app_admin_save") return Response.json({ id: body.p_id ?? "nova" });
    const items = name === "app_admin_list" ? rows[body.p_entity] ?? [] : [];
    return Response.json({ items, total: items.length, page: 1, page_size: 20 });
  }));
});

afterEach(() => {
  cleanup();
  cache.clear();
  vi.unstubAllGlobals();
});

function show() {
  render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={["/admin/cursos/c?aba=estrutura"]}>
        <Routes><Route path="/admin/cursos/:id" element={<CourseEditor />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const saves = () => calls.filter(({ name }) => name === "app_admin_save").map(({ body }) => body);

it("importa uma lista de aulas como rascunho, na ordem, com slug sem repetição", async () => {
  show();
  const module = (await screen.findByRole("heading", { name: /Módulo vazio/ })).closest("section")!;
  fireEvent.click(within(module).getByRole("button", { name: "Importar lista de aulas" }));
  fireEvent.change(await screen.findByLabelText("Títulos das aulas"), { target: { value: "Boas-vindas\n\n  Instalação  \nBoas-vindas" } });
  fireEvent.click(screen.getByRole("button", { name: "Criar aulas" }));
  await waitFor(() => expect(saves()).toHaveLength(3));
  expect(calls.find(({ name }) => name === "app_admin_default_section")?.body).toEqual({ p_module_id: "n" });
  expect(saves().map((body) => body.p_data)).toMatchObject([
    { title: "Boas-vindas", slug: "boas-vindas", order_index: 0, status: "draft", section_id: "auto-nova", is_required: true },
    { title: "Instalação", slug: "instalacao", order_index: 1, status: "draft", section_id: "auto-nova" },
    { title: "Boas-vindas", slug: "boas-vindas-2", order_index: 2, status: "draft", section_id: "auto-nova" },
  ]);
});

it("recusa lista vazia sem chamar o servidor", async () => {
  show();
  const module = (await screen.findByRole("heading", { name: /Módulo vazio/ })).closest("section")!;
  fireEvent.click(within(module).getByRole("button", { name: "Importar lista de aulas" }));
  fireEvent.change(await screen.findByLabelText("Títulos das aulas"), { target: { value: "  \n " } });
  fireEvent.click(screen.getByRole("button", { name: "Criar aulas" }));
  expect(await screen.findByText("Digite ao menos um título.")).toBeInTheDocument();
  expect(saves()).toHaveLength(0);
});

it("duplica a aula como rascunho no fim da mesma seção", async () => {
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Editar aula Exercício" }));
  fireEvent.click(await screen.findByRole("button", { name: "Duplicar aula" }));
  await waitFor(() => expect(saves()).toHaveLength(1));
  expect(saves()[0].p_data).toMatchObject({
    title: "Exercício (cópia)", slug: "exercicio-copia", section_id: "s", order_index: 1, status: "draft", video_id: null,
  });
});

it("falha no meio da importação: informa quantas foram criadas e tira da lista as que já existem", async () => {
  vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const name = String(input).split("/").at(-1)!, body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    calls.push({ name, body });
    if (name === "app_admin_default_section") return Response.json("auto-nova");
    if (name === "app_admin_save") return body.p_data.title === "Terceira"
      ? Response.json({ message: "Falha ao gravar." }, { status: 500 })
      : Response.json({ id: "nova" });
    return Response.json({ items: rows[body.p_entity] ?? [], total: (rows[body.p_entity] ?? []).length, page: 1, page_size: 20 });
  });
  show();
  const module = (await screen.findByRole("heading", { name: /Módulo vazio/ })).closest("section")!;
  fireEvent.click(within(module).getByRole("button", { name: "Importar lista de aulas" }));
  fireEvent.change(await screen.findByLabelText("Títulos das aulas"), { target: { value: "Primeira\nSegunda\nTerceira\nQuarta" } });
  fireEvent.click(screen.getByRole("button", { name: "Criar aulas" }));
  expect(await screen.findByText(/2 de 4 aulas foram criadas/)).toBeInTheDocument();
  expect(screen.getByLabelText("Títulos das aulas")).toHaveValue("Terceira\nQuarta");
});
