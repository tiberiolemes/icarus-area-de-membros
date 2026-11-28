import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { rpc } from "../api";
import { RatingForm } from "../rating";
import { Modal } from "../ui";
import "./rating-invite.css";

type Prompt = { kind: string; target: "course" | "event"; id: string; title: string; rating: { stars: number; comment: string } | null };

const titles: Readonly<Record<string, string | undefined>> = {
  course_30: "Como está sendo o curso?",
  course_done: "Como foi o curso?",
  event: "Como foi o encontro?",
};
// Contas que já consultaram o convite neste carregamento da página: no máximo um cartão por visita.
const asked = new Set<string>();

/** Convite de avaliação de curso ou encontro, no estilo da referência: cabeçalho escuro com a marca e o item avaliado. */
export function RatingInvite({ memberId, brand }: { memberId: string; brand: ReactNode }) {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (asked.has(memberId)) return;
    asked.add(memberId);
    // O convite é complementar: se a consulta falhar, a tela segue sem ele.
    rpc<Prompt | null>("app_rating_prompt").then(setPrompt, () => {});
  }, [memberId]);
  // Aberto sem botão de origem, o diálogo não tem para onde devolver o foco: ele volta ao título da tela.
  useEffect(() => {
    if (closed) (document.querySelector<HTMLElement>("#main h1") ?? document.getElementById("main"))?.focus({ preventScroll: true });
  }, [closed]);
  const title = prompt && titles[prompt.kind];
  if (!prompt || !title || closed) return null;
  const close = () => setClosed(true);
  return (
    <Modal open onOpenChange={(open) => { if (!open) close(); }} trigger={null} contentClass="rating-invite"
      title={title} description="Leva 5 segundos e ajuda muito.">
      <div className="rating-invite-head" data-theme="dark">
        {brand}
        <p>{prompt.title}</p>
      </div>
      <RatingForm target={prompt.target} id={prompt.id} initial={prompt.rating} testimonialNotice={prompt.target === "course"}
        starsHint="Toque nas estrelas para dar sua nota."
        onSaved={(saved) => {
          queryClient.setQueryData(["app_my_rating", { p_target: prompt.target, p_id: prompt.id }], { stars: saved.stars, comment: saved.comment });
          close();
        }}
        onSkip={() => {
          close();
          // Se a dispensa não gravar, o convite volta na próxima visita; o aluno já pediu para fechar.
          void rpc("app_rating_prompt_dismiss", { p_kind: prompt.kind, p_id: prompt.id }).catch(() => {});
        }} />
    </Modal>
  );
}
