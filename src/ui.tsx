import {
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { ButtonHTMLAttributes, FormEvent, InputHTMLAttributes, ReactNode, Ref } from "react";
import { Link, UNSAFE_LocationContext, useLocation, useNavigationType } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, ArrowLeft, Check, Crown, Eye, EyeOff, Inbox, Search as SearchIcon, X } from "lucide-react";
import { errorMessage } from "./api";
import { cancelDraftWrite, clearDraft, draftDate, draftFields, draftStorageKey, isDraftField, readDraft, restoreDraft, scheduleDraftWrite, type SavedDraft } from "./draft";
import "./stitch-primitives.css";

export function Heading({
  title,
  children,
  action,
  level = 1,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  level?: 1 | 2;
}) {
  const Title = level === 1 ? "h1" : "h2";
  return (
    <header className="page-heading">
      <div>
        <Title tabIndex={-1}>{title}</Title>
        {children && <p>{children}</p>}
      </div>
      {action}
    </header>
  );
}

export function NotFound({ to = "/app/cursos", label = "Voltar aos cursos" }: { to?: string; label?: string }) {
  return (
    <>
      <Heading title="Página não encontrada" />
      <p>O endereço pode ter mudado ou não estar mais disponível.</p>
      <Link className="button" to={to}>
        {label}
      </Link>
    </>
  );
}

type NavigationTab = { id: string; label: ReactNode } & (
  | { to: string; onClick?: () => void }
  | { onClick: () => void; disabled?: boolean }
);

export function NavigationTabs({
  label,
  selected,
  items,
  children,
}: {
  label: string;
  selected: string;
  items: readonly NavigationTab[];
  children?: ReactNode;
}) {
  return (
    <nav className="tabs" aria-label={label}>
      {items.map((item) => {
        const current = item.id === selected ? "page" : undefined;
        return "to" in item ? (
          <Link
            key={item.id}
            className="button"
            to={item.to}
            aria-current={current}
            onClick={item.onClick}
          >
            {item.label}
          </Link>
        ) : (
          <button
            key={item.id}
            type="button"
            disabled={item.disabled}
            aria-current={current}
            onClick={item.onClick}
          >
            {item.label}
          </button>
        );
      })}
      {children}
    </nav>
  );
}

export function SectionHeading({
  title,
  actions,
  level = 2,
  className = "section-heading",
}: {
  title: ReactNode;
  actions?: ReactNode;
  level?: 2 | 3 | 4;
  className?: string;
}) {
  const Title = `h${level}` as const;
  return (
    <div className={className}>
      <Title>{title}</Title>
      {actions}
    </div>
  );
}

export function Notice({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <div className="notice" role={error ? "alert" : "status"}>
      <AlertCircle size={20} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
/** Papel vindo do servidor (profiles.role); o perfil não aceita editar o papel. */
export function AdminBadge() {
  return <span className="badge admin-badge"><Crown size={12} aria-hidden="true" />Admin</span>;
}
export function Loading() {
  return (
    <div className="skeleton" role="status" aria-label="Carregando conteúdo">
      <p>Carregando conteúdo…</p>
      <div aria-hidden="true"><span /><span /><span /></div>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty"><Inbox size={20} aria-hidden="true" /><div>{children}</div></div>;
}
export function QueryState({
  query,
  children,
}: {
  query: { isPending: boolean; error: unknown; refetch: () => unknown };
  children: ReactNode;
}) {
  if (query.isPending) return <Loading />;
  if (query.error)
    return (
      <div className="query-error">
        <Notice error>{errorMessage(query.error)}</Notice>
        <button type="button" onClick={() => query.refetch()}>Tentar novamente</button>
      </div>
    );
  return <>{children}</>;
}
const FormErrors = createContext<Record<string, string>>({});
const FormBusy = createContext(false);
export const useFormBusy = () => useContext(FormBusy);
export function Password({
  label,
  hint,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: string;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false),
    busy = useFormBusy();
  return (
    <div className="password-field">
      <Field label={label} hint={hint}>
        <input
          {...props}
          type={visible ? "text" : "password"}
          data-sensitive="password"
          disabled={busy || props.disabled}
        />
      </Field>
      <button
        type="button"
        className="password-toggle"
        disabled={busy || props.disabled}
        aria-label={`${visible ? "Ocultar" : "Mostrar"} ${label.toLocaleLowerCase("pt-BR")}`}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  );
}
function validationMessage(input: HTMLInputElement) {
  const v = input.validity;
  if (v.valueMissing)
    return input.type === "checkbox" ? "Marque esta opção para continuar." : "Preencha este campo.";
  if (v.typeMismatch)
    return input.type === "email"
      ? "Informe um email válido."
      : "Informe um endereço válido.";
  if (v.tooShort) return `Use pelo menos ${input.minLength} caracteres.`;
  if (v.tooLong) return `Use no máximo ${input.maxLength} caracteres.`;
  if (v.rangeUnderflow) return `Informe um valor a partir de ${input.min}.`;
  if (v.rangeOverflow) return `Informe um valor até ${input.max}.`;
  if (v.stepMismatch || v.badInput) return "Informe um número válido.";
  return "Confira o formato deste campo.";
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  const id = useId(),
    errors = useContext(FormErrors),
    input = isValidElement<{
      name?: string;
      id?: string;
      "aria-invalid"?: boolean;
      "aria-describedby"?: string;
      "aria-labelledby"?: string;
    }>(children)
      ? children
      : null,
    name = input?.props.name,
    error = name ? errors[name] : undefined;
  return (
    <label className="field">
      <span id={id + "-label"}>{label}</span>
      {input
        ? cloneElement(input, {
            id: input.props.id ?? id,
            "aria-labelledby": id + "-label",
            "aria-invalid": !!error,
            "aria-describedby": error
              ? id + "-error"
              : hint
                ? id + "-hint"
                : undefined,
          })
        : children}
      {hint && <small id={id + "-hint"}>{hint}</small>}
      {error && (
        <small className="field-error" id={id + "-error"}>
          {error}
        </small>
      )}
    </label>
  );
}
/** Caixa de seleção com o erro de validação ligado a ela, como no Field. */
export function CheckField({
  name,
  required = false,
  disabled = false,
  children,
}: {
  name: string;
  required?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  const id = useId(),
    error = useContext(FormErrors)[name];
  return (
    <>
      <label className="check">
        <input
          type="checkbox"
          name={name}
          required={required}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error ? id + "-error" : undefined}
        />
        {children}
      </label>
      {error && (
        <small className="field-error check-error" id={id + "-error"}>
          {error}
        </small>
      )}
    </>
  );
}
export const FormHeadingTarget = createContext<HTMLElement | null>(null);

export function SubmitInHeading({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const target = useContext(FormHeadingTarget);
  return enabled && target ? createPortal(children, target) : children;
}

export const DraftOwner = createContext<string | null>(null);
export const FormDraftReady = createContext<((ready: boolean) => void) | null>(null);

export function useDraftKey(label: string, record?: false | string) {
  const owner = useContext(DraftOwner);
  const location = useContext(UNSAFE_LocationContext)?.location;
  return owner && location && record !== false
    ? draftStorageKey(owner, `${location.pathname}${location.search}|${label}|${record || ""}`) : null;
}

export function useDraft(label: string, record: false | string | undefined, read: () => SavedDraft["fields"], ready = true) {
  const key = useDraftKey(label, record);
  const [pending, setPending] = useState<{ key: string; draft: SavedDraft } | null>(null);
  const offered = pending?.key === key ? pending.draft : null;
  useEffect(() => {
    if (!key) return;
    const draft = readDraft(key);
    if (draft && (!ready || JSON.stringify(draft.fields) !== JSON.stringify(read()))) {
      cancelDraftWrite(key);
      setPending({ key, draft });
    } else {
      setPending(null);
    }
  }, [key, read, ready]);
  useEffect(() => key ? () => cancelDraftWrite(key) : undefined, [key]);

  return {
    enabled: key !== null,
    pending: offered,
    schedule: (fields = read) => {
      if (key && !offered) scheduleDraftWrite(key, fields);
    },
    hide: () => {
      if (key) cancelDraftWrite(key);
      setPending(null);
    },
    discard: () => {
      if (key) clearDraft(key);
      setPending(null);
    },
  };
}

export function DraftNotice({ draft, onRecover, onDiscard, ready = true }: {
  draft: SavedDraft; onRecover: () => void; onDiscard: () => void; ready?: boolean;
}) {
  function act(button: HTMLButtonElement, action: () => void) {
    const form = button.form;
    action();
    Array.from(form?.elements ?? []).filter(isDraftField).find((field) => field.type !== "hidden")?.focus();
  }
  return (
    <Notice>
      <p>Há um rascunho não salvo {draftDate(draft.savedAt)}.</p>
      <div className="form-actions">
        <button type="button" disabled={!ready} onClick={(event) => act(event.currentTarget, onRecover)}>Recuperar rascunho</button>
        <button type="button" onClick={(event) => act(event.currentTarget, onDiscard)}>Descartar</button>
      </div>
    </Notice>
  );
}

/** Janela do clique duplo: depois de um sucesso, nova ativação nesse intervalo é o segundo clique. */
export const settleMs = 1000;
/**
 * Trava de envio de Form e Action: ignora nova ativação enquanto a anterior grava e por 1 s depois do sucesso,
 * para o segundo clique de um clique duplo não gravar de novo com resposta rápida. Erro, ou tarefa que devolve
 * false (falhou e já mostrou o erro), libera na hora. O ref barra até dois cliques no mesmo frame.
 */
export function useSingleSubmit() {
  const until = useRef(0);
  const [busy, setBusy] = useState(false);
  return {
    busy,
    locked: () => until.current > Date.now(),
    async run(task: () => Promise<unknown>) {
      if (until.current > Date.now()) return;
      until.current = Infinity;
      setBusy(true);
      try {
        until.current = (await task()) === false ? 0 : Date.now() + settleMs;
      } catch (error) {
        until.current = 0;
        throw error;
      } finally {
        setBusy(false);
      }
    },
  };
}

export function Form({
  children,
  onSave,
  label = "Salvar",
  className = "",
  onDone,
  successMessage = "Salvo com sucesso.",
  disabled = false,
  submitDisabled = false,
  secondaryAction,
  submitInHeading = false,
  draft,
  draftReady = true,
  dirty: dirtyProp,
  errorKey,
}: {
  children: ReactNode;
  onSave: (data: FormData, form: HTMLFormElement) => Promise<unknown>;
  label?: string;
  className?: string;
  onDone?: () => void;
  successMessage?: string;
  disabled?: boolean;
  submitDisabled?: boolean;
  secondaryAction?: ReactNode;
  submitInHeading?: boolean;
  draft?: false | string;
  draftReady?: boolean;
  /** Alteração pendente medida pela tela; sem ele, qualquer evento input conta, mesmo digitar e apagar. */
  dirty?: boolean;
  /** Ao mudar, some o aviso do último envio: a tela trocou o que está à vista (a etapa do cadastro, por exemplo). */
  errorKey?: unknown;
}) {
  const formId = useId();
  const guard = useSingleSubmit(),
    busy = guard.busy;
  const [error, setError] = useState(""),
    [saved, setSaved] = useState(false),
    [fields, setFields] = useState<Record<string, string>>({}),
    [dirty, setDirty] = useState(false);
  const summary = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const restoring = useRef(false);
  const savingFields = useRef<SavedDraft["fields"] | null>(null);
  const [draftFieldsReady, setDraftFieldsReady] = useState(true);
  const canRecoverDraft = draftReady && draftFieldsReady;
  const readFields = useCallback(() => formRef.current ? savingFields.current ?? draftFields(formRef.current) : [], []);
  const localDraft = useDraft(label, draft, readFields, canRecoverDraft);
  // Ajuste na própria renderização, sem um quadro com o aviso antigo.
  const [errorFor, setErrorFor] = useState(errorKey);
  if (errorFor !== errorKey) {
    setErrorFor(errorKey);
    setError("");
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // A trava vem antes da validação: o segundo clique depois do sucesso não acusa o campo que o envio limpou.
    if (guard.locked() || disabled || submitDisabled) return;
    const form = e.currentTarget;
    setFields({});
    if (!form.checkValidity()) {
      setError("Confira os campos indicados antes de enviar.");
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    if (localDraft.enabled) savingFields.current = draftFields(form);
    setError("");
    setSaved(false);
    void guard.run(async () => {
      try {
        await onSave(new FormData(form), form);
        localDraft.discard();
        setDirty(false);
        setSaved(true);
        onDone?.();
      } catch (err) {
        setError(errorMessage(err));
        requestAnimationFrame(() => summary.current?.focus());
        return false;
      } finally {
        savingFields.current = null;
      }
    });
  }
  return (
    <FormErrors.Provider value={fields}>
      <FormBusy.Provider value={busy}>
        <Unsaved dirty={dirtyProp ?? dirty} />
        <form
          id={formId}
          ref={formRef}
          className={`form ${className}`}
          noValidate
          onInput={(event) => {
            setDirty(true);
            setSaved(false);
            if (localDraft.enabled && !restoring.current && isDraftField(event.target)) localDraft.schedule();
          }}
          onInvalidCapture={(event) => {
            event.preventDefault();
            const input = event.target as HTMLInputElement;
            if (input.name)
              setFields((old) => ({
                ...old,
                [input.name]: validationMessage(input),
              }));
          }}
          onSubmit={submit}
          aria-busy={busy}
        >
          {localDraft.pending && !busy && !disabled && (
            <DraftNotice draft={localDraft.pending} ready={canRecoverDraft} onDiscard={localDraft.discard} onRecover={() => {
              if (!formRef.current || !localDraft.pending) return;
              restoring.current = true;
              try {
                restoreDraft(formRef.current, localDraft.pending.fields);
                localDraft.hide();
              } finally {
                restoring.current = false;
              }
            }} />
          )}
          {error && (
            <div className="notice" role="alert" tabIndex={-1} ref={summary}>
              <AlertCircle size={20} />
              <div>
                <strong>Revise o envio</strong>
                <p>{error}</p>
              </div>
            </div>
          )}
          <fieldset disabled={busy || disabled}>
            <FormDraftReady.Provider value={setDraftFieldsReady}>{children}</FormDraftReady.Provider>
            <div className="form-actions">
              <SubmitInHeading enabled={submitInHeading}>
                <button className="primary" type="submit" form={formId} disabled={busy || disabled || submitDisabled}>
                  {busy ? "Enviando…" : label}
                </button>
              </SubmitInHeading>
              {secondaryAction}
              {saved && successMessage && (
                <span role="status">
                  <Check size={18} aria-hidden="true" /> {successMessage}
                </span>
              )}
            </div>
          </fieldset>
        </form>
      </FormBusy.Provider>
    </FormErrors.Provider>
  );
}
export const value = (data: FormData, key: string) =>
  String(data.get(key) ?? "").trim();
export const nullable = (data: FormData, key: string) =>
  value(data, key) || null;
export function Back({ to, label = "Voltar" }: { to: string; label?: string }) {
  return (
    <Link className="back" to={to} state={{ restoreScroll: true }}>
      <ArrowLeft size={18} />
      {label}
    </Link>
  );
}
export function Pager({
  page,
  total,
  onChange,
  label = "Paginação",
}: {
  page: number;
  total: number;
  onChange: (page: number) => void;
  label?: string;
}) {
  return (
    <nav className="pagination" aria-label={label}>
      <span>
        {total} registro{total === 1 ? "" : "s"} · página {page} de{" "}
        {Math.max(1, Math.ceil(total / 20))}
      </span>
      <button disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Anterior
      </button>
      <button disabled={page * 20 >= total} onClick={() => onChange(page + 1)}>
        Próxima
      </button>
    </nav>
  );
}
export function Search({
  initial = "",
  onSearch,
  label,
  placeholder = "Buscar…",
  variant = "default",
}: {
  initial?: string;
  onSearch: (query: string) => void;
  label?: string;
  placeholder?: string;
  variant?: "default" | "stitch";
}) {
  const id = useId();
  const [query, setQuery] = useState(initial);
  useEffect(() => setQuery(initial), [initial]);
  return (
    <form
      className={variant === "stitch" ? "search stitch-search" : "search"}
      role="search"
      aria-label={label}
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(value(new FormData(e.currentTarget), "q"));
      }}
    >
      <label className="sr-only" htmlFor={id}>
        {label ?? "Buscar"}
      </label>
      <input
        id={id}
        name="q"
        placeholder={placeholder}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <button type="submit" aria-label={label ?? "Buscar"}>
        {variant === "stitch" ? <SearchIcon size={18} aria-hidden="true" /> : "Buscar"}
      </button>
    </form>
  );
}
export function Modal({
  title,
  trigger,
  children,
  description,
  open,
  onOpenChange,
  formAction = false,
  contentClass = "",
}: {
  title: string;
  trigger: ReactNode;
  children: ReactNode;
  description?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  formAction?: boolean;
  contentClass?: string;
}) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className={`dialog ${contentClass}`}>
          {formAction ? <div className="editor-title">
            <Dialog.Title>{title}</Dialog.Title>
            <div className="heading-submit" ref={setTarget} />
          </div> : <Dialog.Title>{title}</Dialog.Title>}
          <Dialog.Description>
            {description ?? "Revise os dados antes de confirmar."}
          </Dialog.Description>
          <FormHeadingTarget.Provider value={target}>{children}</FormHeadingTarget.Provider>
          <Dialog.Close className="icon-button close" aria-label="Fechar">
            <X />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
/**
 * Botão que grava, com a trava de useSingleSubmit. Aceita os atributos do botão do lugar (classe, rótulos, ícone).
 * `run` que devolve false já mostrou o próprio erro: libera na hora e não repete a mensagem aqui.
 */
export function Action({
  children,
  run,
  confirm,
  disabled = false,
  primary = false,
  busyLabel = "Aguarde…",
  keepFocus = false,
  bare = false,
  className,
  "aria-disabled": ariaDisabled,
  "aria-busy": ariaBusy,
  ...button
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "disabled" | "children"> & {
  children: ReactNode;
  run: () => Promise<unknown>;
  confirm?: string;
  disabled?: boolean;
  primary?: boolean;
  /** Conteúdo enquanto grava; alternâncias e ícones repetem o próprio conteúdo. */
  busyLabel?: ReactNode;
  /** Enquanto grava, aria-disabled no lugar de disabled: o foco fica no controle. */
  keepFocus?: boolean;
  /** Sem o span.action, para quem já tem o próprio contêiner. */
  bare?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const [error, setError] = useState("");
  const guard = useSingleSubmit();
  const holding = keepFocus && guard.busy;
  const content = (
    <>
      <button
        {...button}
        className={primary ? ["primary", className].filter(Boolean).join(" ") : className}
        disabled={disabled || (guard.busy && !keepFocus)}
        aria-disabled={holding || ariaDisabled}
        aria-busy={ariaBusy ?? (guard.busy || undefined)}
        onClick={() => {
          if (guard.locked() || ariaDisabled === true || ariaDisabled === "true" || (confirm && !window.confirm(confirm))) return;
          setError("");
          guard.run(run).catch((err) => setError(errorMessage(err)));
        }}
      >
        {guard.busy ? busyLabel : children}
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
  return bare ? content : <span className="action">{content}</span>;
}
const scrollPositions = new Map<string, number>();
export function RouteFocus({ name = "Icarus" }: { name?: string }) {
  const { pathname, search, key, state } = useLocation(),
    navigation = useNavigationType();
  // O nome da instalação pode chegar depois da primeira tela; o título acompanha sem mover o foco.
  const installation = useRef(name);
  installation.current = name;
  useEffect(() => {
    const heading = document.getElementById("main")?.querySelector("h1");
    if (heading?.textContent) document.title = `${heading.textContent.trim()} · ${name}`;
  }, [name]);
  const previousPath = useRef(pathname);
  useEffect(() => {
    // Busca, lista e caixa de filtro só mudam o endereço da mesma tela: o foco fica no controle e a rolagem também.
    // keepFocus vale sem depender do foco: o Safari não foca caixa de seleção no clique.
    const searching = previousPath.current === pathname && navigation !== "POP" &&
      (state?.keepFocus || document.activeElement?.closest('form[role="search"], select, input[type="checkbox"]'));
    previousPath.current = pathname;
    let observer: MutationObserver | undefined;
    if (!searching) {
      const content = document.getElementById("main") ?? document.body;
      let lastHeading: HTMLElement | null = null;
      function updateHeading(onNavigation: boolean) {
        const heading = content.querySelector<HTMLElement>("h1");
        // Cada tela ganha título próprio (WCAG 2.4.2): o H1 que recebe o foco e o nome da instalação.
        if (!heading?.textContent || heading.closest("[hidden]")) return;
        const title = `${heading.textContent.trim()} · ${installation.current}`;
        if (document.title !== title) document.title = title;
        if (heading !== lastHeading && (onNavigation || document.activeElement === document.body || document.activeElement === lastHeading)) {
          if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
        lastHeading = heading;
      }
      updateHeading(true);
      observer = new MutationObserver(() => updateHeading(false));
      observer.observe(content, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
      window.scrollTo(
      0,
      navigation === "POP"
        ? (scrollPositions.get(key) ?? 0)
        : state?.restoreScroll
          ? (scrollPositions.get(pathname + search) ?? 0)
          : 0,
      );
    }
    return () => {
      observer?.disconnect();
      scrollPositions.set(key, window.scrollY);
      scrollPositions.set(pathname + search, window.scrollY);
    };
  }, [pathname, key]);
  return null;
}
export function Unsaved({ dirty }: { dirty: boolean }) {
  useEffect(() => {
    if (!dirty) return;
    const fn = (event: BeforeUnloadEvent) => {
        event.preventDefault();
      },
      navigate = (event: MouseEvent) => {
        const target = (event.target as HTMLElement).closest("a[href]");
        if (!target) return;
        const href = target.getAttribute("href");
        if (
          !href ||
          href.startsWith("#") ||
          target.getAttribute("target") === "_blank"
        )
          return;
        if (
          !window.confirm(
            "Você tem alterações não salvas. Deseja sair desta edição?",
          )
        ) {
          event.preventDefault();
          event.stopPropagation();
        }
      };
    window.addEventListener("beforeunload", fn);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", fn);
      document.removeEventListener("click", navigate, true);
    };
  }, [dirty]);
  return null;
}
export function Progress({
  value: percent,
  done,
  total,
}: {
  value: number;
  done?: number;
  total?: number;
}) {
  return (
    <div className="progress">
      <progress
        value={percent}
        max={100}
        aria-label={`${percent}% concluído`}
      />
      <span>
        {done !== undefined ? `${done}/${total} aulas · ` : ""}
        {percent}%
      </span>
    </div>
  );
}
