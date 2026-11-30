import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AppWindow, Download, Eye, ImageIcon, Maximize, Pencil, TextAlignStart, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { cache, edge, useRpc } from "../api";
import { AccessBrand, AccessLayout, InstallationLogo, accessColor } from "../access-layout";
import { accessBackgrounds, accessLayouts, accessScreenProblem, readAccessScreen, trimAccessText, type AccessScreen } from "../access-screen";
import { acceptOf, brandAssetUrl, checkImageFile, type AssetPreview } from "../brand";
import { readModules } from "../modules";
import { finalLimit, optimizeFile, overLimit } from "../optimize";
import { Field, Form, Modal, Notice, QueryState } from "../ui";
import type { PublicContext } from "./access";
import { logoHint } from "./admin-brand";
import "./admin-access.css";

export type AccessDraft = { screen: AccessScreen; logo?: AssetPreview & { file: File }; background?: { file: File; url: string } };

const backgroundTypes = "image/png,image/jpeg,image/webp";
const notBackground = "A imagem do plano de fundo precisa ser PNG, JPG ou WebP.";

async function dimensions(file: File) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error(notBackground); });
  const { width, height } = bitmap;
  bitmap.close();
  return { width, height };
}

/** Confere a imagem de fundo, otimiza e devolve o arquivo a enviar com a URL da prévia. A Edge confere tipo, conteúdo, peso e lados de novo. */
export async function chooseBackground(file: File) {
  if (!backgroundTypes.split(",").includes(file.type)) throw new Error(notBackground);
  const tooBig = overLimit(file);
  if (tooBig) throw new Error(tooBig);
  // O tamanho mínimo vale para o original, conferido só aqui: a otimização pode reduzir a imagem.
  const original = await dimensions(file);
  if (original.width < 1920 || original.height < 1080) throw new Error("A imagem precisa ter pelo menos 1920 × 1080 pixels.");
  const optimized = await optimizeFile(file);
  const heavy = finalLimit(optimized);
  if (heavy) throw new Error(heavy);
  // O teto vale para o arquivo que sobe: a otimização limita a área, não cada lado, e devolve o original quando não ganha peso.
  const final = optimized === file ? original : await dimensions(optimized);
  if (final.width > 4096 || final.height > 4096) throw new Error("A imagem do plano de fundo precisa ter no máximo 4096 px de cada lado.");
  return { file: optimized, url: URL.createObjectURL(optimized) };
}

/** O multipart da Edge upload: as oito chaves com os textos aparados, e os arquivos novos. */
export function accessForm(draft: AccessDraft) {
  const { screen } = draft;
  const sendsBackground = !!draft.background && screen.background === "image";
  const body = new FormData();
  body.set("kind", "access-screen");
  body.set("settings", JSON.stringify({
    layout: screen.layout, flipped: screen.flipped, title: trimAccessText(screen.title), description: trimAccessText(screen.description),
    text_color: screen.text_color, background: screen.background,
    background_path: sendsBackground ? null : screen.background_path, logo_path: screen.logo_path,
  }));
  if (draft.logo) body.set("logo", draft.logo.file);
  if (sendsBackground) body.set("background", draft.background!.file);
  return body;
}

const tabs = [["texts", "Textos", TextAlignStart], ["background", "Plano de fundo", AppWindow], ["logo", "Logotipo", ImageIcon]] as const;
type Tab = (typeof tabs)[number][0];
const textColors = [["black", "Preto", "#09090b"], ["white", "Branco", "#ffffff"]] as const;
const characters = (text: string) => [...trimAccessText(text)].length;
type Pick = "logo" | "background";

export function AdminAccess() {
  const context = useRpc<PublicContext>("app_public_context");
  return (
    <QueryState query={context}>
      {context.data && <AccessEditor context={context.data} />}
    </QueryState>
  );
}

function AccessEditor({ context }: { context: PublicContext }) {
  const saved = readAccessScreen(context.access_screen);
  const [draft, setDraft] = useState<AccessDraft>(() => ({ screen: saved }));
  const [tab, setTab] = useState<Tab>("texts");
  // Cancelar remonta o Form para zerar o aviso de saída e o erro dele.
  const [version, setVersion] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const screen = draft.screen;
  const changed = !!draft.logo || !!draft.background || JSON.stringify(screen) !== JSON.stringify(saved);
  const update = (change: Partial<AccessScreen>) => setDraft((current) => ({ ...current, screen: { ...current.screen, ...change } }));
  // A URL temporária sai quando a escolha é trocada, cancelada ou salva e quando a aba fecha.
  useEffect(() => () => { if (draft.logo) URL.revokeObjectURL(draft.logo.url); }, [draft.logo]);
  useEffect(() => () => { if (draft.background) URL.revokeObjectURL(draft.background.url); }, [draft.background]);
  // Só a última escolha de cada arquivo vale: a de um arquivo trocado, cancelado ou da aba fechada é descartada.
  const picks = useRef({ logo: 0, background: 0 });
  useEffect(() => () => { picks.current.logo++; picks.current.background++; }, []);
  const [preparing, setPreparing] = useState({ logo: false, background: false });
  const [problems, setProblems] = useState({ logo: "", background: "" });
  const logoInput = useRef<HTMLInputElement>(null), backgroundInput = useRef<HTMLInputElement>(null), changeLogo = useRef<HTMLButtonElement>(null);

  const color = accessColor(context);
  const savedLogo = brandAssetUrl(screen.logo_path);
  const ownLogo = draft.logo ? { src: draft.logo.url, ratio: draft.logo.ratio }
    : savedLogo ? { src: savedLogo, ratio: screen.logo_ratio ?? undefined } : null;
  const download = savedLogo ?? brandAssetUrl(context.logo_light);
  const image = draft.background?.url ?? brandAssetUrl(screen.background_path);
  // A mesma moldura de AccessFrame, com o rascunho no lugar do salvo e o exemplo do Login sem título de página nem id.
  const layout = (
    <AccessLayout preview screen={screen} color={color}
      imageUrl={screen.background === "image" ? image : null}
      help={readModules(context.modules).help}
      logo={<AccessBrand context={context} override={ownLogo} />}>
      <LoginSample />
    </AccessLayout>
  );

  async function choose<T extends { url: string }>(kind: Pick, input: HTMLInputElement, prepare: (file: File) => Promise<T>, use: (chosen: T) => void) {
    const file = input.files?.[0];
    // Vazio, o mesmo arquivo pode ser escolhido de novo.
    input.value = "";
    if (!file) return;
    const pick = ++picks.current[kind];
    setPreparing((current) => ({ ...current, [kind]: true }));
    setProblems((current) => ({ ...current, [kind]: "" }));
    try {
      const chosen = await prepare(file);
      if (pick === picks.current[kind]) use(chosen);
      else URL.revokeObjectURL(chosen.url);
    } catch (failure) {
      if (pick === picks.current[kind]) setProblems((current) => ({ ...current, [kind]: failure instanceof Error ? failure.message : "Não foi possível ler esta imagem." }));
    } finally {
      if (pick === picks.current[kind]) setPreparing((current) => ({ ...current, [kind]: false }));
    }
  }

  function forget(kind: Pick) {
    picks.current[kind]++;
    setPreparing((current) => ({ ...current, [kind]: false }));
    setProblems((current) => ({ ...current, [kind]: "" }));
  }

  function cancel() {
    forget("logo");
    forget("background");
    setDraft({ screen: saved });
    setVersion((current) => current + 1);
    requestAnimationFrame(() => root.current?.querySelector<HTMLInputElement>("input[name=access_layout]:checked")?.focus());
  }

  return (
    <div ref={root} className="admin-access" data-tour="admin-settings-access">
      <Form
        key={version}
        className="admin-access-form"
        draft={false}
        label="Salvar"
        successMessage="Tela de acesso salva."
        submitDisabled={!changed || preparing.logo || preparing.background}
        dirty={changed}
        secondaryAction={<button type="button" disabled={!changed} onClick={cancel}>Cancelar</button>}
        onSave={async () => {
          const problem = accessScreenProblem(screen, !!draft.background);
          if (problem) throw new Error(problem);
          const result = await edge<{ access_screen?: unknown }>("upload", accessForm(draft));
          setDraft({ screen: readAccessScreen(result.access_screen) });
          await cache.invalidateQueries({ queryKey: ["app_public_context"] });
        }}
      >
        <div className="admin-access-layouts" role="radiogroup" aria-label="Layout da tela de acesso">
          {accessLayouts.map(([key, label]) => (
            <label key={key} className="admin-access-layout">
              <input type="radio" name="access_layout" value={key} checked={screen.layout === key} onChange={() => update({ layout: key })} />
              <span className="admin-access-thumb" data-layout={key} data-flipped={screen.flipped} aria-hidden="true">
                <span className="admin-access-thumb-visual" />
                <span className="admin-access-thumb-form"><span /><span /><span /><span /></span>
              </span>
              {label}
            </label>
          ))}
        </div>
        <div className="admin-access-flip">
          {/* Só muda o rascunho; o evento input tira a mensagem de salvo, como nos outros campos. */}
          <button type="button" role="switch" className="notification-switch" aria-checked={screen.flipped}
            aria-labelledby="access-flip" aria-describedby="access-flip-description"
            onClick={(event) => {
              update({ flipped: !screen.flipped });
              event.currentTarget.dispatchEvent(new Event("input", { bubbles: true }));
            }}>
            <span aria-hidden="true" />
          </button>
          <div>
            <strong id="access-flip">Alternar disposição</strong>
            <p id="access-flip-description">Inverte a posição dos elementos na tela de acesso.</p>
          </div>
        </div>
        <div className="admin-access-deck">
          <div className="admin-access-tabs" role="tablist" aria-label="Personalização da tela de acesso"
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const index = tabs.findIndex(([key]) => key === tab);
              const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
                : (index + tabs.length + (event.key === "ArrowRight" ? 1 : -1)) % tabs.length;
              setTab(tabs[next][0]);
              event.currentTarget.querySelector<HTMLButtonElement>(`#access-tab-${tabs[next][0]}`)?.focus();
            }}>
            {tabs.map(([key, label, Icon]) => (
              <button key={key} type="button" role="tab" id={`access-tab-${key}`} aria-selected={tab === key}
                aria-controls={`access-panel-${key}`} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>
                <Icon size={18} aria-hidden="true" />{label}
              </button>
            ))}
          </div>
          <section id="access-panel-texts" role="tabpanel" aria-labelledby="access-tab-texts" className="admin-access-panel"
            hidden={tab !== "texts"} tabIndex={0}>
            <p>Personalize o título e a descrição exibidos ao lado do formulário de acesso. Deixe o campo em branco para ocultá-lo.</p>
            {/* Sem maxLength: o limite conta caracteres, como o banco, e a recusa vem ao salvar. */}
            <Field label="Título de destaque" hint={`${characters(screen.title)}/100`}>
              <input name="access_title" autoComplete="off" value={screen.title} onChange={(event) => update({ title: event.currentTarget.value })} />
            </Field>
            <Field label="Descrição" hint={`${characters(screen.description)}/300`}>
              <textarea name="access_description" rows={4} value={screen.description} onChange={(event) => update({ description: event.currentTarget.value })} />
            </Field>
            <p className="admin-access-label" id="access-text-color">Cor do título e descrição</p>
            <div className="admin-access-colors" role="radiogroup" aria-labelledby="access-text-color">
              {textColors.map(([key, label, hex]) => (
                <label key={key} className="admin-access-color">
                  <input type="radio" name="access_text_color" value={key} checked={screen.text_color === key} onChange={() => update({ text_color: key })} />
                  <span style={{ background: hex }} aria-hidden="true" />
                  {label}
                </label>
              ))}
            </div>
          </section>
          <section id="access-panel-background" role="tabpanel" aria-labelledby="access-tab-background" className="admin-access-panel"
            hidden={tab !== "background"} tabIndex={0}>
            <p>Escolha um plano de fundo ou envie sua própria imagem. Os planos de fundo coloridos seguem a Cor da marca, configurada em Plataforma e marca.</p>
            <div className="admin-access-brand-color">
              <span style={{ background: color }} aria-hidden="true" />
              <div><strong>Cor da marca</strong> <code>{color}</code></div>
              <Link to="?aba=marca#cor-da-marca">Alterar a cor da marca</Link>
            </div>
            <p className="admin-access-label" id="access-backgrounds">Planos de fundo</p>
            <div className="admin-access-backgrounds" role="radiogroup" aria-labelledby="access-backgrounds">
              {accessBackgrounds.map(([key, label]) => (
                <label key={key} className="admin-access-background">
                  <input type="radio" name="access_background" value={key} checked={screen.background === key} onChange={() => update({ background: key })} />
                  <span className="access-bg" data-background={key} style={{ "--access-color": color } as CSSProperties} aria-hidden="true" />
                  {label}
                </label>
              ))}
              {image && (
                <label className="admin-access-background">
                  <input type="radio" name="access_background" value="image" checked={screen.background === "image"} onChange={() => update({ background: "image" })} />
                  <span className="access-bg" data-background="image" style={{ backgroundImage: `url("${image}")` }} aria-hidden="true" />
                  Imagem
                </label>
              )}
            </div>
            <p className="admin-access-label">Ou envie seu próprio arquivo</p>
            <button type="button" className="admin-access-attach" aria-labelledby="access-attach" aria-describedby="access-attach-hint"
              onClick={() => backgroundInput.current?.click()}>
              <span aria-hidden="true"><ImageIcon size={24} /></span>
              <strong id="access-attach">Anexar imagem</strong>
              <small id="access-attach-hint">Formatos: PNG, JPG ou WebP (até 500 KB depois de otimizada) · Tamanho mínimo: <span>1920 × 1080</span> pixels</small>
            </button>
            <input ref={backgroundInput} type="file" accept={backgroundTypes} hidden aria-labelledby="access-attach"
              onChange={(event) => void choose("background", event.currentTarget, chooseBackground,
                (background) => setDraft((current) => ({ ...current, background, screen: { ...current.screen, background: "image" } })))} />
            {/* Montada desde o início: leitor de tela anuncia a região viva quando o texto muda, não quando ela aparece. */}
            <p role="status">{preparing.background ? "Otimizando a imagem…" : null}</p>
            {problems.background && <Notice error>{problems.background}</Notice>}
          </section>
          <section id="access-panel-logo" role="tabpanel" aria-labelledby="access-tab-logo" className="admin-access-panel"
            hidden={tab !== "logo"} tabIndex={0}>
            <p>Envie o logotipo que será exibido acima do formulário de acesso, na primeira tela que o usuário verá ao entrar na plataforma.</p>
            <div className="admin-access-logo">
              <span className="admin-access-logo-image"><InstallationLogo context={context} override={ownLogo} /></span>
              <div className="admin-access-logo-name">
                <strong>{draft.logo?.file.name ?? (screen.logo_path ? "Logo exclusiva da tela de acesso" : "Logo de Plataforma e marca")}</strong>
                <small id="access-logo-hint">{logoHint}</small>
              </div>
              <div className="admin-access-logo-actions">
                {ownLogo && (
                  <button type="button" className="icon-button admin-access-remove" aria-label="Remover logo exclusiva" title="Remover logo exclusiva"
                    onClick={(event) => {
                      forget("logo");
                      setDraft((current) => ({ ...current, logo: undefined, screen: { ...current.screen, logo_path: null } }));
                      // O botão some: o foco vai para Trocar logo, e o evento input tira a mensagem de salvo.
                      event.currentTarget.dispatchEvent(new Event("input", { bubbles: true }));
                      requestAnimationFrame(() => changeLogo.current?.focus());
                    }}>
                    <Trash2 size={20} aria-hidden="true" />
                  </button>
                )}
                {/* Nova aba: o aviso de saída deixa passar, e o Storage, em outra origem, ignora download; ?download= pede o anexo. */}
                {(draft.logo || download) && (
                  <a className="button icon-button" href={draft.logo?.url ?? `${download}?download=`} download={draft.logo?.file.name ?? ""}
                    target="_blank" rel="noopener noreferrer" aria-label="Baixar logo" title="Baixar logo">
                    <Download size={20} aria-hidden="true" />
                  </a>
                )}
                <button ref={changeLogo} type="button" className="icon-button" aria-label="Trocar logo" title="Trocar logo" aria-describedby="access-logo-hint"
                  onClick={() => logoInput.current?.click()}>
                  <Pencil size={20} aria-hidden="true" />
                </button>
              </div>
              <input ref={logoInput} type="file" accept={acceptOf("light")} hidden aria-label="Trocar logo"
                onChange={(event) => void choose("logo", event.currentTarget, async (file) => ({ file, ...await checkImageFile(file, "light") }),
                  (logo) => setDraft((current) => ({ ...current, logo })))} />
            </div>
            <p role="status">{preparing.logo ? "Preparando a prévia…" : null}</p>
            {draft.logo?.warnings.map((warning) => <Notice key={warning}>{warning}</Notice>)}
            {problems.logo && <Notice error>{problems.logo}</Notice>}
            <p className="admin-access-note">
              Sem logo exclusiva, a tela de acesso usa a logo de Plataforma e marca, a colorida no tema claro e a branca no escuro. A logo enviada aqui vale só para a tela de acesso, nos dois temas, e Remover volta à logo de Plataforma e marca.
            </p>
          </section>
        </div>
        <div className="admin-access-preview">
          <header>
            <h2>Pré-visualização</h2>
            <Modal title="Pré-visualização em tela cheia" description="A tela de acesso com as alterações ainda não salvas."
              contentClass="admin-access-fullscreen"
              trigger={<button type="button" className="admin-access-expand">Visualizar em tela cheia <Maximize size={18} aria-hidden="true" /></button>}>
              <div inert>{layout}</div>
            </Modal>
          </header>
          <PreviewStage>{layout}</PreviewStage>
        </div>
      </Form>
    </div>
  );
}

/** A tela em 1280 × 720, reduzida à largura do painel. */
function PreviewStage({ children }: { children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    if (!stage.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 1280));
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={stage} className="admin-access-stage" inert>
      <div className="admin-access-canvas" style={{ zoom: scale }}>{children}</div>
    </div>
  );
}

/** O formulário de entrar como aparece ao aluno, só para olhar: sem h1, main nem id. */
function LoginSample() {
  return (
    <>
      <p className="admin-access-sample-title">Entre na sua área de membros</p>
      <div className="form">
        <label className="field"><span>Email</span><input type="email" readOnly /></label>
        <div className="login-password">
          <div className="password-field">
            <label className="field"><span>Senha</span><input type="password" readOnly /></label>
            <button type="button" className="password-toggle" aria-label="Mostrar senha"><Eye size={20} /></button>
          </div>
          <div className="login-recovery"><Link className="text-action" to="/recuperar">Esqueci minha senha</Link></div>
        </div>
        <div className="form-actions"><button type="button" className="primary">Entrar</button></div>
      </div>
      <p className="login-signup">Ainda não tem conta? <Link className="text-action" to="/cadastro">Criar conta</Link></p>
    </>
  );
}
