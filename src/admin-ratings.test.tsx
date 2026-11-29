import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";

vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:58521");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-public-key");
});
const { profile } = vi.hoisted(() => ({ profile: { role: "admin" } }));
vi.mock("./auth", () => ({
  useAuth: () => ({ session: {}, loading: false }),
  useBootstrap: () => ({ data: { profile, settings: { modules: {} } } }),
}));

import { cache } from "./api";
import { AdminRatings } from "./pages/admin-ratings";

const course = { id: "916ac1ab-3236-41f6-b175-137947819100", title: "Curso de teste" };
const rating = (id: string, values: Record<string, unknown>) => ({
  id, target: "course", target_title: course.title, course_title: course.title, stars: 5, comment: "",
  featured: false, member_name: "Aluna Um", created_at: "2026-10-01T15:00:00Z", updated_at: "2026-11-27T15:00:00Z", ...values,
});

function show(role: string, featureError = "") {
  profile.role = role;
  let featured = role === "instructor", comment = "Curso ótimo.";
  const requests: { name: string; args: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const name = String(input).split("/").at(-1)!;
    const args = JSON.parse(String(init?.body ?? "{}"));
    requests.push({ name, args });
    switch (name) {
      case "app_admin_ratings":
        return Response.json({
          summary: { count: 4, average: 3.3, distribution: [1, 0, 1, 1, 1] },
          items: [
            rating("r1", { comment, featured }),
            rating("r2", { stars: 3, member_name: "Aluno Dois" }),
            rating("r3", { target: "lesson", target_title: "Aula um", stars: 4, comment: "Aula boa." }),
            rating("r4", { target: "event", target_title: "Encontro de teste", course_title: null, stars: 1, comment: "Áudio ruim." }),
          ],
          total: 4, page: 1, page_size: 20,
        });
      case "app_admin_list":
        return Response.json({ items: [course], total: 1, page: 1, page_size: 20 });
      case "app_admin_rating_feature":
        // A recusa simula o aluno editando o comentário depois que a tela abriu.
        if (featureError) {
          comment = "Texto novo do aluno.";
          return Response.json({ code: "P0001", message: featureError }, { status: 400 });
        }
        featured = args.p_featured;
        return Response.json({ id: args.p_id, featured });
      default:
        return Response.json({});
    }
  }));
  render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={["/admin/avaliacoes"]}><AdminRatings /></MemoryRouter>
    </QueryClientProvider>,
  );
  return requests;
}
const listArgs = (requests: { name: string; args: Record<string, unknown> }[]) =>
  requests.filter(({ name }) => name === "app_admin_ratings").map(({ args }) => args);

afterEach(() => {
  cleanup();
  cache.clear();
  vi.unstubAllGlobals();
});

it("mostra média, contagem, distribuição e a lista com estrelas, comentário, aluno e data", async () => {
  const requests = show("admin");
  expect(await screen.findByText("Curso ótimo.")).toBeVisible();
  expect(screen.getByRole("heading", { level: 1, name: "Avaliações" })).toBeVisible();
  const metrics = screen.getByLabelText("Resumo das avaliações");
  expect(within(metrics).getByText("3,3")).toBeVisible();
  expect(within(metrics).getByText("4")).toBeVisible();
  expect(within(metrics).getByText("5 estrelas").closest("li")).toHaveTextContent("5 estrelas1");
  expect(within(metrics).getByText("2 estrelas").closest("li")).toHaveTextContent("2 estrelas0");
  const items = screen.getAllByRole("article");
  expect(items).toHaveLength(4);
  expect(within(items[0]).getByRole("img", { name: "5 de 5 estrelas" })).toBeVisible();
  expect(items[0]).toHaveTextContent("Aluna Um");
  expect(within(items[0]).getByText(/27 de nov\. de 2026/)).toBeVisible();
  expect(items[0]).not.toHaveTextContent("1 de out.");
  expect(items[1]).toHaveTextContent("Sem comentário");
  expect(items[2]).toHaveTextContent("Aula · Aula um · Curso de teste");
  expect(items[3]).toHaveTextContent("Encontro · Encontro de teste");
  expect(listArgs(requests)).toEqual([{ p_target: null, p_course_id: null, p_from: null, p_through: null, p_page: 1 }]);
});

it("os filtros de tipo, curso e período vão para o servidor", async () => {
  const requests = show("instructor");
  await screen.findByText("Curso ótimo.");
  fireEvent.change(screen.getByRole("combobox", { name: "Tipo" }), { target: { value: "course" } });
  await screen.findByRole("option", { name: course.title });
  fireEvent.change(screen.getByRole("combobox", { name: "Curso" }), { target: { value: course.id } });
  fireEvent.click(screen.getByRole("button", { name: "Período: Todo o período" }));
  fireEvent.click(await screen.findByRole("button", { name: "Últimos 7 dias" }));
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  await waitFor(() => expect(listArgs(requests).at(-1)).toEqual({
    p_target: "course", p_course_id: course.id, p_from: day(-6), p_through: day(0), p_page: 1,
  }));
  fireEvent.change(screen.getByRole("combobox", { name: "Tipo" }), { target: { value: "event" } });
  expect(screen.getByRole("combobox", { name: "Curso" })).toBeDisabled();
  await waitFor(() => expect(listArgs(requests).at(-1)).toMatchObject({ p_target: "event", p_course_id: null }));
});

it("só o admin liga Mostrar como depoimento, e só no comentário de curso", async () => {
  const requests = show("admin");
  await screen.findByText("Curso ótimo.");
  const toggle = screen.getByRole("switch", { name: "Mostrar como depoimento" });
  expect(screen.getAllByRole("switch")).toHaveLength(1);
  expect(screen.getAllByRole("article")[0]).toContainElement(toggle);
  expect(toggle).toHaveAttribute("aria-checked", "false");
  fireEvent.click(toggle);
  await waitFor(() => expect(screen.getByRole("switch", { name: "Mostrar como depoimento" })).toHaveAttribute("aria-checked", "true"));
  expect(requests).toContainEqual({ name: "app_admin_rating_feature", args: { p_id: "r1", p_featured: true, p_updated_at: "2026-11-27T15:00:00Z" } });
});

it("clique duplo em Mostrar como depoimento grava uma vez, mesmo com a resposta chegando antes do segundo clique", async () => {
  const requests = show("admin");
  await screen.findByText("Curso ótimo.");
  const toggle = screen.getByRole("switch", { name: "Mostrar como depoimento" });
  toggle.focus();
  fireEvent.click(toggle);
  await waitFor(() => expect(screen.getByRole("switch", { name: "Mostrar como depoimento" })).toHaveAttribute("aria-checked", "true"));
  expect(screen.getByRole("switch", { name: "Mostrar como depoimento" })).toHaveFocus();
  fireEvent.click(screen.getByRole("switch", { name: "Mostrar como depoimento" }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(requests.filter(({ name }) => name === "app_admin_rating_feature")).toHaveLength(1);
  expect(screen.getByRole("switch", { name: "Mostrar como depoimento" })).toHaveAttribute("aria-checked", "true");
});

it("comentário editado depois da leitura: mostra a recusa e o texto novo, sem ligar", async () => {
  const requests = show("admin", "O comentário mudou. Confira o texto novo.");
  fireEvent.click(await screen.findByRole("switch", { name: "Mostrar como depoimento" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("O comentário mudou. Confira o texto novo.");
  expect(await screen.findByText("Texto novo do aluno.")).toBeVisible();
  expect(screen.queryByText("Curso ótimo.")).toBeNull();
  expect(screen.getByRole("switch", { name: "Mostrar como depoimento" })).toHaveAttribute("aria-checked", "false");
  expect(listArgs(requests)).toHaveLength(2);
});

it("o instrutor vê o depoimento marcado, sem o interruptor", async () => {
  const requests = show("instructor");
  await screen.findByText("Curso ótimo.");
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.getAllByRole("article")[0]).toHaveTextContent("Depoimento na página do curso");
  expect(requests.some(({ name }) => name === "app_admin_rating_feature")).toBe(false);
});

it("a ajuda da tela abre o artigo das avaliações", async () => {
  show("instructor");
  fireEvent.click(screen.getByRole("link", { name: "Ajuda da administração" }));
  const dialog = within(await screen.findByRole("dialog"));
  expect(await dialog.findByRole("heading", { name: "Acompanhar as avaliações dos alunos" })).toBeVisible();
});
