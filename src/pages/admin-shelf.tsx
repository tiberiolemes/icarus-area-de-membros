import { useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Eye, Library, ListOrdered, Pencil, Plus, Tags, Type } from "lucide-react";
import { cache, errorMessage, rpc, useRpc } from "../api";
import { useBootstrap } from "../auth";
import { shelfLabel, useModules } from "../modules";
import { byShelfName, optionLabel, shelfCosts, shelfKinds, shelfLevels, trimShelfText, type AdminShelfData } from "../shelf";
import { Action, Back, Empty, Field, Form, Modal, Notice, QueryState } from "../ui";
import { OrderControl, useDragOrder } from "./admin-drag";
import type { Row } from "./admin-data";
import { AdminSurface } from "./admin-surface";
import "../admin-content.css";
import "./admin-shelf.css";

const route = "/admin/prateleira";
const description = "Cadastre as ferramentas e os repositórios que você indica, organize as categorias e escolha a ordem da página.";
type AdminShelfItem = AdminShelfData["items"][number];
type Category = AdminShelfData["categories"][number];

/** Apara e conta como o banco (trimShelfText), não como o trim do JavaScript. */
const field = (data: FormData, key: string, multiline = false) => trimShelfText(String(data.get(key) ?? ""), multiline);
const itemCount = (count: number) => count === 0 ? "Nenhum item" : count === 1 ? "1 item" : `${count} itens`;

/** Depois de gravar: o painel e as páginas do membro e do visitante; nome e frase também trocam o menu e o cabeçalho. */
async function refresh(menu = false) {
  await Promise.all(["app_admin_shelf", "app_shelf", "app_portal_shelf", ...(menu ? ["bootstrap", "app_public_context"] : [])]
    .map((key) => cache.invalidateQueries({ queryKey: [key] })));
}

/** A lista inteira na nova ordem; o servidor recusa se outra aba criou ou excluiu um item. Com ou sem erro, a lista volta do servidor. */
async function saveOrder(ordered: Row[]) {
  try {
    await rpc("app_admin_reorder_shelf", { p_ids: ordered.map(({ id }) => id) });
  } finally {
    await refresh();
  }
}

function CategoryRow({ category, onRenamed, onDeleted }: { category: Category; onRenamed: () => void; onDeleted: () => void }) {
  const [renaming, setRenaming] = useState(false),
    [refusal, setRefusal] = useState("");
  const notice = useRef<HTMLDivElement>(null);
  return (
    <li>
      <div>
        <strong>{category.name}</strong>
        <span className="shelf-admin-meta">{itemCount(category.item_count)}</span>
        {refusal && <div tabIndex={-1} ref={notice}><Notice error>{refusal}</Notice></div>}
      </div>
      <div className="actions">
        <Modal title="Renomear categoria" open={renaming} onOpenChange={setRenaming}
          trigger={<button type="button" aria-label={`Renomear ${category.name}`}><Pencil size={18} aria-hidden="true" />Renomear</button>}>
          {/* Com ou sem recusa, a lista volta do servidor, como no reordenar: outra aba pode ter mudado a categoria. */}
          <Form label="Salvar categoria" successMessage="" onDone={() => { setRenaming(false); onRenamed(); }} onSave={async (data) => {
            try {
              await rpc("app_admin_save_shelf_category", { p_id: category.id, p_name: field(data, "name") });
            } finally {
              await refresh();
            }
          }}>
            <Field label="Nome da categoria">
              <input name="name" required autoComplete="off" defaultValue={category.name} />
            </Field>
          </Form>
        </Modal>
        {category.item_count === 0 && (
          <Action aria-label={`Excluir ${category.name}`} confirm={`Excluir a categoria ${category.name}?`} run={async () => {
            setRefusal("");
            try {
              await rpc("app_admin_delete_shelf_category", { p_id: category.id });
            } catch (error) {
              // A recusa fica na linha, e não no Action: com um item vindo de outra aba, a lista nova tira o botão.
              setRefusal(errorMessage(error));
              await refresh();
              requestAnimationFrame(() => notice.current?.focus());
              return;
            }
            await refresh();
            onDeleted();
          }}>
            Excluir
          </Action>
        )}
      </div>
    </li>
  );
}

function ShelfPanel({ data }: { data: AdminShelfData }) {
  const { shelf: on } = useModules();
  const [reordering, setReordering] = useState(false),
    [renamed, setRenamed] = useState(false);
  const categoriesTitle = useRef<HTMLHeadingElement>(null);
  const drag = useDragOrder("shelf_items", reordering ? data.items : [], saveOrder);
  const names = new Map(data.categories.map(({ id, name }) => [id, name]));
  const categories = [...data.categories].sort(byShelfName);
  return (
    <AdminSurface className="admin-content" section="prateleira" trail={["Administração", data.name]} title={data.name} description={description}
      action={
        <div className="editor-actions">
          <Link className="button primary" to={`${route}/novo`}><Plus size={18} aria-hidden="true" />Novo item</Link>
          {/* Desligado, o shell mostraria Recurso indisponível em /app/prateleira, como em todo módulo. */}
          {on && <Link className="button" to="/app/prateleira"><Eye size={18} aria-hidden="true" />Ver a página</Link>}
        </div>
      }>
      <div className="shelf-admin" data-tour="admin-shelf">
        <section className="settings-panel" aria-labelledby="shelf-name">
          <header>
            <h2 id="shelf-name"><Type size={20} aria-hidden="true" /> Nome e apresentação</h2>
          </header>
          <Form label="Salvar nome e frase" successMessage="Nome e frase salvos." className="shelf-admin-form" onSave={async (form) => {
            await rpc("app_admin_save_shelf", { p_name: field(form, "name"), p_intro: field(form, "intro") });
            await refresh(true);
          }}>
            <Field label="Nome" hint="Aparece no menu, no título da página, no Google e na imagem de compartilhamento. O endereço continua /prateleira.">
              <input name="name" required autoComplete="off" defaultValue={data.name} />
            </Field>
            <Field label="Frase de apresentação" hint="Opcional. Aparece no topo da página e na descrição para o Google e as redes sociais.">
              <input name="intro" autoComplete="off" defaultValue={data.intro} />
            </Field>
          </Form>
        </section>

        <section className="settings-panel" aria-labelledby="shelf-items">
          <header className="settings-toolbar">
            <h2 id="shelf-items"><Library size={20} aria-hidden="true" /> Itens</h2>
            {data.items.length > 1 && (
              <button type="button" aria-pressed={reordering} onClick={() => setReordering(!reordering)}>
                <ListOrdered size={18} aria-hidden="true" />
                Reordenar
              </button>
            )}
          </header>
          {reordering && <p>Arraste pela alça ou use Subir e Descer para mudar a ordem.</p>}
          {drag.notice}
          {data.items.length ? (
            <ul className="shelf-admin-list">
              {data.items.map((item) => (
                <li key={item.id} {...drag.rowProps(item)}>
                  <div>
                    <strong>{item.name}</strong>
                    <span className="shelf-admin-meta">
                      {optionLabel(shelfKinds, item.kind)} · {names.get(item.category_id ?? "") ?? "Sem categoria"} · {item.status === "published" ? "Publicado" : "Rascunho"}
                    </span>
                    {(item.tested || item.featured) && (
                      <span className="shelf-admin-badges">
                        {item.tested && <span className="badge shelf-tested">Testado por mim</span>}
                        {item.featured && <span className="badge">Comece por estas</span>}
                      </span>
                    )}
                  </div>
                  <div className="actions">
                    {reordering && <OrderControl row={item} siblings={data.items} drag={drag} />}
                    {drag.handle(item)}
                    <Link className="button" to={`${route}/${item.id}`} aria-label={`Editar ${item.name}`}>
                      <Pencil size={18} aria-hidden="true" />Editar
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : <Empty>Nenhum item cadastrado. Use Novo item para começar.</Empty>}
        </section>

        <section className="settings-panel" aria-labelledby="shelf-categories">
          <header>
            <h2 id="shelf-categories" ref={categoriesTitle} tabIndex={-1}><Tags size={20} aria-hidden="true" /> Categorias</h2>
            <p>As categorias viram o filtro da página, em ordem alfabética. Só dá para excluir categoria sem itens.</p>
          </header>
          {categories.length ? (
            <ul className="shelf-admin-list">
              {categories.map((category) => (
                <CategoryRow key={category.id} category={category} onRenamed={() => setRenamed(true)}
                  onDeleted={() => { setRenamed(false); categoriesTitle.current?.focus(); }} />
              ))}
            </ul>
          ) : <Empty>Nenhuma categoria criada.</Empty>}
          <p className="settings-module-status" role="status">{renamed ? "Categoria salva." : ""}</p>
          <Form label="Adicionar categoria" successMessage="Categoria criada." className="shelf-admin-new" onSave={async (form, element) => {
            await rpc("app_admin_save_shelf_category", { p_id: null, p_name: field(form, "name") });
            element.reset();
            setRenamed(false);
            await refresh();
          }}>
            <Field label="Nova categoria">
              <input name="name" required autoComplete="off" />
            </Field>
          </Form>
        </section>
      </div>
    </AdminSurface>
  );
}

function ItemEditor({ data, item }: { data: AdminShelfData; item?: AdminShelfItem }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [confirming, setConfirming] = useState(false);
  const savedId = useRef<string>(undefined);
  const featuredHint = useId();
  const select = (name: string, list: readonly (readonly [string, string])[], current: string) => (
    <select name={name} defaultValue={current}>
      {list.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  );
  return (
    <AdminSurface className="admin-content" section="prateleira-item" formAction
      trail={["Administração", { label: data.name, to: route }, item ? "Editar item" : "Novo item"]}
      title={item ? "Editar item" : "Novo item"}
      description={item?.name ?? "Preencha a indicação e escolha se ela já aparece na página."}
      action={item && (
        <Modal open={confirming} onOpenChange={setConfirming} title="Excluir item"
          description="O item sai do painel e da página. Esta ação não pode ser desfeita."
          trigger={<button type="button">Excluir item</button>}>
          <Form className="danger-confirm" label="Excluir item" successMessage=""
            secondaryAction={<button type="button" onClick={() => setConfirming(false)}>Cancelar</button>}
            onSave={async () => {
              await rpc("app_admin_delete_shelf_item", { p_id: item.id });
              // Sai antes da leitura nova, para o editor não mostrar Item indisponível; a lista tira o item pelo state.
              navigate(route, { replace: true, state: { deleted: item.id } });
              await refresh();
            }}>
            <p>{item.name}</p>
          </Form>
        </Modal>
      )}>
      <section className="settings-panel">
        {state?.created && <Notice>Item cadastrado.</Notice>}
        <Form label="Salvar item" submitInHeading successMessage="Item salvo." className="shelf-admin-form"
          onSave={async (form) => {
            const result = await rpc<{ id: string }>("app_admin_save_shelf_item", {
              p_id: item?.id ?? null,
              p_item: {
                name: field(form, "name"),
                url: field(form, "url"),
                kind: field(form, "kind"),
                category_id: field(form, "category_id") || null,
                description: field(form, "description"),
                uses: form.getAll("uses").map((use) => trimShelfText(String(use))).filter(Boolean),
                alternative_to: field(form, "alternative_to"),
                getting_started: field(form, "getting_started", true),
                level: field(form, "level"),
                requirements: field(form, "requirements").split(",").map((entry) => trimShelfText(entry)).filter(Boolean),
                cost: field(form, "cost"),
                tested: form.has("tested"),
                featured: form.has("featured"),
                status: field(form, "status"),
              },
            });
            if (!item) savedId.current = result.id;
            await refresh();
          }}
          onDone={() => {
            if (savedId.current) navigate(`${route}/${savedId.current}`, { replace: true, state: { created: true } });
          }}>
          <Field label="Nome">
            <input name="name" required autoComplete="off" defaultValue={item?.name} />
          </Field>
          <Field label="Link" hint="Abrir e Copiar link usam este endereço. Repositório do GitHub ganha a imagem, as estrelas e a data da última atualização.">
            <input name="url" type="url" required autoComplete="off" defaultValue={item?.url} />
          </Field>
          <Field label="Tipo">{select("kind", shelfKinds, item?.kind ?? "tool")}</Field>
          <Field label="Categoria">
            <select name="category_id" defaultValue={item?.category_id ?? ""}>
              <option value="">Sem categoria</option>
              {[...data.categories].sort(byShelfName).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </Field>
          <Field label="Descrição de uma linha">
            <input name="description" required autoComplete="off" defaultValue={item?.description} />
          </Field>
          <fieldset className="shelf-admin-uses">
            <legend>Para que serve</legend>
            {[0, 1, 2].map((index) => (
              <Field key={index} label={`Uso ${index + 1}`}>
                <input name="uses" autoComplete="off" defaultValue={item?.uses[index] ?? ""} />
              </Field>
            ))}
          </fieldset>
          <Field label="Alternativa a" hint="Opcional. Ferramenta conhecida que esta substitui.">
            <input name="alternative_to" autoComplete="off" defaultValue={item?.alternative_to} />
          </Field>
          <Field label="Como começar" hint="Texto simples. As quebras de linha aparecem como estão, em fonte monoespaçada.">
            <textarea name="getting_started" rows={4} spellCheck={false} defaultValue={item?.getting_started} />
          </Field>
          <Field label="Nível">{select("level", shelfLevels, item?.level ?? "easy")}</Field>
          <Field label="Requisitos" hint="Separe por vírgula. Até 6, com até 40 caracteres cada.">
            <input name="requirements" autoComplete="off" defaultValue={item?.requirements.join(", ")} />
          </Field>
          <Field label="Custo">{select("cost", shelfCosts, item?.cost ?? "free")}</Field>
          <label className="check">
            <input type="checkbox" name="tested" defaultChecked={item?.tested} />
            Testado por mim
          </label>
          <label className="check">
            <input type="checkbox" name="featured" defaultChecked={item?.featured} aria-describedby={featuredHint} />
            Comece por estas
          </label>
          <small className="shelf-admin-hint" id={featuredHint}>O item aparece na seção do topo da página.</small>
          <Field label="Estado" hint="Rascunhos ficam fora da página.">
            {select("status", [["draft", "Rascunho"], ["published", "Publicado"]], item?.status ?? "draft")}
          </Field>
        </Form>
      </section>
    </AdminSurface>
  );
}

export function AdminShelf() {
  const { item } = useParams<{ item: string }>();
  const deleted: unknown = useLocation().state?.deleted;
  const query = useRpc<AdminShelfData>("app_admin_shelf");
  const name = shelfLabel(useBootstrap().data?.settings?.shelf_name);
  const data = query.data;
  if (!data) return (
    <AdminSurface className="admin-content" section="prateleira" trail={["Administração", name]} title={name} description={description}>
      <QueryState query={query}>{null}</QueryState>
    </AdminSurface>
  );
  // O item excluído no editor sai da lista junto com a navegação, antes da leitura nova. Tirá-lo do cache não serve: a
  // leitura do cache é síncrona e a navegação é uma transição, então o editor ainda aberto mostraria Item indisponível.
  if (!item) return <ShelfPanel data={deleted ? { ...data, items: data.items.filter(({ id }) => id !== deleted) } : data} />;
  const current = data.items.find(({ id }) => id === item);
  if (item !== "novo" && !current) return <><Back to={route} /><Empty>Item indisponível.</Empty></>;
  return <ItemEditor key={item} data={data} item={current} />;
}
