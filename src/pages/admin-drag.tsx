import { useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { cache, errorMessage } from "../api";
import { moveItem } from "../reorder";
import { Action, Notice } from "../ui";
import { save, text, type Row } from "./admin-data";

// Cursos, módulos e aulas têm título; os itens da Prateleira, nome.
const rowName = (row: Row) => text(row, "title") || text(row, "name");

/** Grava `order_index` só nos itens cuja posição mudou, o mesmo caminho das setas. */
export async function persistOrder(entity: string, ordered: Row[]) {
  for (const [position, item] of ordered.entries())
    if (Number(item.order_index) !== position) await save(entity, item.id, { order_index: position });
}

type RowProps = HTMLAttributes<HTMLElement> & Partial<Record<`data-${string}`, string | boolean>>;

/**
 * Arraste nativo dentro de uma lista. O item arrastado fica no estado deste hook, então soltar
 * numa linha de outra lista (outra chamada do hook) não faz nada. Linha fora de `siblings` não arrasta.
 * Com `persist`, a nova ordem grava por ele, que também pede a lista de novo; sem ele, por `persistOrder`.
 */
export function useDragOrder(entity: string, siblings: Row[], persist?: (ordered: Row[]) => Promise<unknown>) {
  const [dragged, setDragged] = useState<string | null>(null),
    [over, setOver] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const position = (row: Row) => siblings.findIndex((item) => item.id === row.id);
  const from = siblings.findIndex((item) => item.id === dragged);
  function clear() {
    setDragged(null);
    setOver(null);
  }
  const order = (ordered: Row[]) => persist ? persist(ordered) : persistOrder(entity, ordered);
  /** Trava única da lista: setas e arraste gravam por aqui, então um não começa enquanto o outro grava. */
  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    try {
      await task();
    } finally {
      setBusy(false);
    }
  }
  async function drop(row: Row) {
    const to = position(row);
    clear();
    if (from < 0 || to < 0 || from === to) return;
    setError("");
    await run(async () => {
      try {
        await order(moveItem(siblings, from, to));
      } catch (err) {
        setError(`A nova ordem não foi salva. ${errorMessage(err)}`);
        if (!persist) await cache.invalidateQueries({ queryKey: ["app_admin_list"] });
      }
    });
  }
  return {
    busy,
    run,
    order,
    notice: error ? <Notice error>{error}</Notice> : null,
    rowProps(row: Row): RowProps {
      const index = position(row);
      if (index < 0) return {};
      return {
        "data-drag-row": true,
        "data-dragging": dragged === row.id || undefined,
        // O item ocupa o lugar da linha de destino: descendo, entra depois dela; subindo, antes.
        "data-drop": over === row.id && from >= 0 && from !== index ? (from < index ? "after" : "before") : undefined,
        onDragOver(event) {
          if (from < 0 || busy) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          setOver(row.id);
        },
        onDrop(event) {
          if (from < 0 || busy) return;
          event.preventDefault();
          event.stopPropagation();
          void drop(row);
        },
      };
    },
    handle(row: Row): ReactNode {
      if (position(row) < 0) return null;
      const label = `Arrastar ${rowName(row)}`;
      return (
        <span
          className="drag-handle"
          role="img"
          aria-label={label}
          title={label}
          aria-disabled={busy || undefined}
          draggable={!busy}
          onDragStart={(event) => {
            if (busy) return event.preventDefault();
            event.dataTransfer.effectAllowed = "move";
            // Sem dado, o Firefox não inicia o arraste.
            event.dataTransfer.setData("text/plain", rowName(row));
            const node = event.currentTarget.closest("[data-drag-row]");
            if (node) event.dataTransfer.setDragImage?.(node, 24, 24);
            setError("");
            setDragged(row.id);
          }}
          onDragEnd={clear}
        >
          <GripVertical size={18} aria-hidden="true" />
        </span>
      );
    },
  };
}

/** Subir e Descer de uma linha, pela mesma trava e pelo mesmo caminho de gravação do arraste da lista. */
export function OrderControl({ row, siblings, drag }: { row: Row; siblings: Row[]; drag: ReturnType<typeof useDragOrder> }) {
  const index = siblings.findIndex((item) => item.id === row.id);
  async function move(direction: number) {
    const target = index + direction;
    if (target < 0 || target >= siblings.length) return;
    await drag.run(() => drag.order(moveItem(siblings, index, target)));
  }
  return (
    <div className="order-controls">
      <Action disabled={drag.busy || index <= 0} run={() => move(-1)}>
        <ArrowUp size={18} aria-hidden="true" />
        <span className="sr-only">Subir {rowName(row)}</span>
      </Action>
      <Action disabled={drag.busy || index >= siblings.length - 1} run={() => move(1)}>
        <ArrowDown size={18} aria-hidden="true" />
        <span className="sr-only">Descer {rowName(row)}</span>
      </Action>
    </div>
  );
}

/** Chama o hook uma vez por lista quando as listas são montadas num laço. */
export function DragOrder({ entity, siblings, children }: {
  entity: string;
  siblings: Row[];
  children: (drag: ReturnType<typeof useDragOrder>) => ReactNode;
}) {
  const drag = useDragOrder(entity, siblings);
  return (
    <>
      {drag.notice}
      {children(drag)}
    </>
  );
}
