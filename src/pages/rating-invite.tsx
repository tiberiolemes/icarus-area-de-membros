import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { rpc } from "../api";
import { useBootstrap } from "../auth";
import { RatingForm } from "../rating";
import { Modal, settleMs } from "../ui";
import "./rating-invite.css";

type Prompt = { kind: string; target: "course" | "event"; id: string; title: string; rating: { stars: number; comment: string } | null };

const titles: Readonly<Record<string, string | undefined>> = {
  course_30: "Como está sendo o curso?",
  course_done: "Como foi o curso?",
  event: "Como foi o encontro?",
};
// Contas que já viram um cartão neste carregamento da página: no máximo um por visita.
const shown = new Set<string>();

/** Convite de avaliação de curso ou encontro, no estilo da referência: cabeçalho escuro com o ícone da instalação e o item avaliado. */
export function RatingInvite({ memberId, brand }: { memberId: string; brand: ReactNode }) {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [closed, setClosed] = useState(false);
  const savedAt = useRef(0);
  const portal = useBootstrap().data?.settings.portal_enabled;
  // Consulta nova a cada montagem fora da aula até um cartão aparecer: o marco costuma ser cruzado na aula anterior.
  useEffect(() => {
    if (shown.has(memberId)) return;
    let active = true;
    // O convite é complementar: se a consulta falhar, a tela segue sem ele.
    rpc<Prompt | null>("app_rating_prompt").then((next) => {
      // A resposta que chega depois de o aluno entrar na aula não gasta a visita.
      if (!active || !next || !titles[next.kind]) return;
      shown.add(memberId);
      setPrompt(next);
    }, () => {});
    return () => { active = false; };
  }, [memberId]);
  // Aberto sem botão de origem, o diálogo não tem para onde devolver o foco: ele volta ao título da tela.
  useEffect(() => {
    if (closed) (document.querySelector<HTMLElement>("#main h1") ?? document.getElementById("main"))?.focus({ preventScroll: true });
  }, [closed]);
  const title = prompt && titles[prompt.kind];
  if (!prompt || !title || closed) return null;
  const close = () => setClosed(true);
  return (
    // Com o diálogo menor depois do envio, o segundo clique de um clique duplo pode cair no fundo: ele não fecha o sucesso.
    <Modal open onOpenChange={(open) => { if (!open && Date.now() - savedAt.current >= settleMs) close(); }} trigger={null} contentClass="rating-invite"
      title={title} description={<><span className="sr-only">{prompt.title}.</span> Leva 5 segundos e ajuda muito.</>}>
      <div className="rating-invite-head" data-theme="dark">
        {brand}
        <p>{prompt.title}</p>
      </div>
      {/* O sucesso fica no diálogo, com Fechar; a visita já foi gasta ao aparecer, então fechar não dispensa o marco. */}
      <RatingForm target={prompt.target} id={prompt.id} initial={prompt.rating} testimonialNotice={prompt.target === "course" && (portal ? "public" : true)} inDialog
        starsHint="Toque nas estrelas para dar sua nota."
        onSaved={(saved) => {
          savedAt.current = Date.now();
          queryClient.setQueryData(["app_my_rating", { p_target: prompt.target, p_id: prompt.id }], { stars: saved.stars, comment: saved.comment });
        }}
        onSkip={() => {
          close();
          // Se a dispensa não gravar, o convite volta na próxima visita; o aluno já pediu para fechar.
          void rpc("app_rating_prompt_dismiss", { p_kind: prompt.kind, p_id: prompt.id }).catch(() => {});
        }} />
    </Modal>
  );
}
