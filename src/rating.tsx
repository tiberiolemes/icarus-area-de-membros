import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Star } from "lucide-react";
import { rpc } from "./api";
import { clearDraft } from "./draft";
import { Field, Form, settleMs, useDraftKey } from "./ui";
import "./rating.css";

export type Rating = { id: string; target: string; stars: number; comment: string; featured: boolean; first: boolean };

const notes = [1, 2, 3, 4, 5];
const keys: Record<string, (current: number) => number> = {
  ArrowRight: (current) => current + 1, ArrowUp: (current) => current + 1,
  ArrowLeft: (current) => current - 1, ArrowDown: (current) => current - 1,
  Home: () => 1, End: () => 5,
};

/** Nota de 1 a 5. Sem onChange, só mostra a nota com o rótulo. */
export function Stars({ value, onChange, label, disabled }: {
  value: number; onChange?: (stars: number) => void; label: string; disabled?: boolean;
}) {
  if (!onChange) return <span className="star-rating" role="img" aria-label={label}>
    {notes.map((note) => <Star key={note} size={16} aria-hidden="true" fill={note <= value ? "currentColor" : "none"} />)}
  </span>;
  return <div className="star-rating-input" role="radiogroup" aria-label={label} onKeyDown={(event) => {
    const move = keys[event.key];
    const radio = event.target as HTMLInputElement;
    if (!move || radio.type !== "radio") return;
    // As setas param nas pontas: dar a volta trocaria 5 estrelas por 1.
    event.preventDefault();
    const next = event.currentTarget.querySelectorAll("input")[Math.min(5, Math.max(1, move(Number(radio.value)))) - 1];
    next.focus();
    // O clique nativo marca o rádio e avisa o formulário da mudança, como o mouse.
    if (!next.checked) next.click();
  }}>
    {notes.map((note) => <label key={note} className={note <= value ? "is-filled" : undefined}>
      {/* Só a nota escolhida é parada do Tab, como no rádio nativo; assim o diálogo também abre o foco nela. */}
      <input type="radio" name="stars" value={note} checked={note === value} disabled={disabled}
        tabIndex={value && note !== value ? -1 : undefined} aria-label={note === 1 ? "1 estrela" : `${note} estrelas`} onChange={() => onChange(note)} />
      <Star size={28} aria-hidden="true" fill={note <= value ? "currentColor" : "none"} />
    </label>)}
  </div>;
}

export function RatingForm({ target, id, initial, testimonialNotice, starsHint, onSaved, onSkip, submitLabel = "Enviar avaliação", inDialog = false }: {
  target: "lesson" | "course" | "event";
  id: string;
  initial?: { stars: number; comment: string } | null;
  /** `true`, o aviso de depoimento de sempre; `"public"`, com o portal ligado, o que diz que a página do curso é aberta ao público. */
  testimonialNotice?: boolean | "public";
  /** Legenda sob as estrelas enquanto nenhuma nota foi escolhida. */
  starsHint?: string;
  onSaved?: (rating: Rating) => void;
  onSkip?: () => void;
  submitLabel?: string;
  /** No diálogo, abre no formulário e o sucesso fecha com Fechar; fora dele, quem já avaliou vê o resumo com Editar avaliação. */
  inDialog?: boolean;
}) {
  const [stars, setStars] = useState(initial?.stars ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  // null mostra o formulário; false, o resumo da avaliação que já existia; true, o resumo depois do envio.
  const [sent, setSent] = useState<boolean | null>(!inDialog && initial ? false : null);
  // Avaliação salva enquanto o formulário reaberto por Editar avaliação está na tela; Cancelar volta a ela.
  const [kept, setKept] = useState<{ stars: number; comment: string } | null>(null);
  const draftKey = useDraftKey(submitLabel, `${target}:${id}`);
  const sentAt = useRef(0);
  const status = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (sent) status.current?.focus(); }, [sent]);
  const counter = `${comment.length.toLocaleString("pt-BR")}/2.000 caracteres.`;
  // O segundo clique de um clique duplo em Enviar cai no botão do resumo: logo depois do envio ele não age.
  const settling = () => Date.now() - sentAt.current < settleMs;

  if (sent !== null) return <div className="rating-summary">
    {sent
      ? <p className="rating-summary-title" role="status" tabIndex={-1} ref={status}><Check size={18} aria-hidden="true" /> Sua avaliação foi enviada.</p>
      : <p className="rating-summary-title">Sua avaliação</p>}
    <Stars value={stars} label={`Nota ${stars} de 5`} />
    {comment && <p className="rating-summary-comment">{comment}</p>}
    <div className="form-actions">
      {inDialog
        ? <Dialog.Close asChild><button type="button" className="primary" onClick={(event) => { if (settling()) event.preventDefault(); }}>Fechar</button></Dialog.Close>
        : <button type="button" onClick={(event) => {
          if (settling()) return;
          const scope = event.currentTarget.closest(".rating-summary")?.parentElement;
          setKept({ stars, comment });
          setSent(null);
          // O formulário volta preenchido, com o foco na nota atual.
          requestAnimationFrame(() => scope?.querySelector<HTMLInputElement>('input[name="stars"]:checked')?.focus());
        }}>Editar avaliação</button>}
    </div>
  </div>;

  // Rascunho por item: o convite usa o mesmo formulário em qualquer tela e para itens diferentes.
  return <Form className="rating-form" label={submitLabel} submitDisabled={!stars} successMessage="" draft={`${target}:${id}`}
    secondaryAction={onSkip ? <button type="button" onClick={onSkip}>Pular</button> : kept && <button type="button" onClick={(event) => {
      const scope = event.currentTarget.closest(".rating-form")?.parentElement;
      // Cancelar descarta o que foi digitado, inclusive o rascunho, e volta ao resumo da avaliação salva.
      if (draftKey) clearDraft(draftKey);
      setStars(kept.stars);
      setComment(kept.comment);
      setKept(null);
      setSent(false);
      requestAnimationFrame(() => scope?.querySelector<HTMLButtonElement>(".rating-summary button")?.focus());
    }}>Cancelar</button>}
    onSave={async () => {
      const saved = await rpc<Rating>("app_rate", { p_target: target, p_id: id, p_stars: stars, p_comment: comment.trim() });
      setComment(saved.comment);
      setStars(saved.stars);
      sentAt.current = Date.now();
      setKept(null);
      setSent(true);
      onSaved?.(saved);
    }}>
    <Stars value={stars} onChange={setStars} label="Sua nota" />
    {starsHint && !stars && <p className="star-rating-hint">{starsHint}</p>}
    <Field label="Comentário (opcional)" hint={testimonialNotice === "public"
      ? `${counter} Seu comentário pode aparecer como depoimento na página do curso, aberta ao público, com seu primeiro nome e a inicial do sobrenome.`
      : testimonialNotice
        ? `${counter} Seu comentário pode aparecer como depoimento na página do curso, com seu primeiro nome e a inicial do sobrenome.`
        : counter}>
      <textarea name="comment" maxLength={2000} rows={3} value={comment} placeholder="O que foi bem? O que pode melhorar?"
        onChange={(event) => setComment(event.currentTarget.value)} />
    </Field>
  </Form>;
}
