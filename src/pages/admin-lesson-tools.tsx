import { useState } from "react";
import { ListPlus } from "lucide-react";
import { rpc } from "../api";
import { slugify } from "../slug";
import { Field, Form, Modal } from "../ui";
import { save, text, type Row } from "./admin-data";

const MAX_LINES = 50;

/** Slug livre: acrescenta -2, -3… quando o endereço já existe no módulo ou na própria lista. */
export function freeSlug(title: string, taken: Set<string>) {
  const base = slugify(title) || "aula";
  let slug = base, n = 2;
  while (taken.has(slug)) slug = `${base}-${n++}`;
  taken.add(slug);
  return slug;
}

const draftLesson = (title: string, slug: string, order: number, extra: Record<string, unknown> = {}) => ({
  title, slug, body: "", type: "video", duration_seconds: 0, video_id: null,
  is_preview: false, is_required: true, status: "draft", order_index: order, ...extra,
});

/** Cria várias aulas de uma vez, uma por linha, como rascunho no fim do módulo. */
export function ImportLessons({ moduleId, start, slugs, after }: {
  moduleId: string; start: number; slugs: string[]; after: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Modal
      title="Importar lista de aulas"
      description={`Uma aula por linha, até ${MAX_LINES}. Todas entram como rascunho, no fim do módulo, e você completa vídeo e descrição depois.`}
      open={open}
      onOpenChange={setOpen}
      trigger={<button className="content-append" type="button"><ListPlus size={18} aria-hidden="true" />Importar lista de aulas</button>}
    >
      <Form
        label="Criar aulas"
        successMessage=""
        secondaryAction={<button type="button" onClick={() => setOpen(false)}>Cancelar</button>}
        onSave={async (data, form) => {
          const titles = String(data.get("lines") ?? "").split("\n").map((line) => line.trim().slice(0, 200)).filter(Boolean);
          if (!titles.length) throw new Error("Digite ao menos um título.");
          if (titles.length > MAX_LINES) throw new Error(`Importe até ${MAX_LINES} aulas por vez.`);
          const section = await rpc<string>("app_admin_default_section", { p_module_id: moduleId });
          const taken = new Set(slugs);
          let created = 0;
          try {
            // Em sequência: a ordem das posições é a ordem da lista, e uma falha para no ponto em que parou.
            for (const [index, title] of titles.entries()) {
              await save("lessons", null, draftLesson(title, freeSlug(title, taken), start + index, { section_id: section }));
              created++;
            }
          } catch (err) {
            if (!created) throw err;
            // As já criadas saem da caixa: tentar de novo não as recria.
            form.querySelector<HTMLTextAreaElement>("textarea[name=lines]")!.value = titles.slice(created).join("\n");
            await after();
            throw new Error(`${created} de ${titles.length} aulas foram criadas. As que faltam continuam na lista; tente de novo. ${err instanceof Error ? err.message : ""}`.trim());
          }
          await after();
          setOpen(false);
        }}
      >
        <Field label="Títulos das aulas">
          <textarea name="lines" rows={8} required />
        </Field>
      </Form>
    </Modal>
  );
}

/** Copia a aula (sem vídeo nem materiais) como rascunho, na mesma seção, logo depois da última. */
export async function duplicateLesson(row: Row, siblings: Row[], taken: Set<string>) {
  const title = `${text(row, "title")} (cópia)`.slice(0, 200);
  const order = siblings.length ? Math.max(...siblings.map((item) => Number(item.order_index) || 0)) + 1 : 0;
  return save("lessons", null, draftLesson(title, freeSlug(title, taken), order, {
    section_id: row.section_id, body: text(row, "body"), type: text(row, "type", "video"),
    duration_seconds: Number(row.duration_seconds ?? 0), is_required: !!row.is_required,
  }));
}
