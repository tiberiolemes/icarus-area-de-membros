import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AppWindow, Download, Eye, ImageIcon, Maximize, TextAlignStart } from "lucide-react";
import { Link } from "react-router-dom";
import { cache, edge, useRpc } from "../api";
import { AccessLayout, InstallationLogo } from "../access-layout";
import { accessBackgrounds, accessLayouts, accessScreenProblem, readAccessScreen, trimAccessText, type AccessScreen } from "../access-screen";
import { brandAssetUrl } from "../brand";
import { readModules } from "../modules";
import { Field, Form, Modal, QueryState } from "../ui";
import type { PublicContext } from "./access";
import "./admin-access.css";

export type AccessDraft = { screen: AccessScreen; logo?: { file: File; url: string; ratio: number }; background?: { file: File; url: string } };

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
  const release = (old: AccessDraft) => [old.logo?.url, old.background?.url].forEach((url) => url && URL.revokeObjectURL(url));

  const name = context.name || "Icarus";
  const color = /^#[0-9a-f]{6}$/i.test(context.brand_color ?? "") ? context.brand_color! : "#000000";
  const savedLogo = brandAssetUrl(screen.logo_path);
  const ownLogo = draft.logo ? { src: draft.logo.url, ratio: draft.logo.ratio }
    : savedLogo ? { src: savedLogo, ratio: screen.logo_ratio ?? undefined } : null;
  const download = savedLogo ?? brandAssetUrl(context.logo_light);
  // A mesma moldura de AccessFrame, com o rascunho no lugar do salvo e o exemplo do Login sem título de página nem id.
  const layout = (
    <AccessLayout preview screen={screen} color={color}
      imageUrl={screen.background === "image" ? draft.background?.url ?? brandAssetUrl(screen.background_path) : null}
      help={readModules(context.modules).help}
      logo={<Link to={context.portal_enabled ? "/" : "/entrar"} aria-label={`${name}, início`}
        className={["access-brand", name !== "Icarus" && "public-installation-name"].filter(Boolean).join(" ")}>
        <InstallationLogo context={context} override={ownLogo} />
      </Link>}>
      <LoginSample />
    </AccessLayout>
  );

  function cancel() {
    release(draft);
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
        submitDisabled={!changed}
        secondaryAction={<button type="button" disabled={!changed} onClick={cancel}>Cancelar</button>}
        onSave={async () => {
          const problem = accessScreenProblem(screen, !!draft.background);
          if (problem) throw new Error(problem);
          const result = await edge<{ access_screen?: unknown }>("upload", accessForm(draft));
          release(draft);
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
          {/* Só muda o rascunho; o evento input marca o Form como alterado, como os outros campos. */}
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
            </div>
          </section>
          <section id="access-panel-logo" role="tabpanel" aria-labelledby="access-tab-logo" className="admin-access-panel"
            hidden={tab !== "logo"} tabIndex={0}>
            <p>Envie o logotipo que será exibido acima do formulário de acesso, na primeira tela que o usuário verá ao entrar na plataforma.</p>
            <div className="admin-access-logo">
              <span className="admin-access-logo-image"><InstallationLogo context={context} override={ownLogo} /></span>
              <strong>{draft.logo?.file.name ?? (screen.logo_path ? "Logo exclusiva da tela de acesso" : "Logo de Plataforma e marca")}</strong>
              {download && (
                <a className="button icon-button" href={download} download aria-label="Baixar logo" title="Baixar logo">
                  <Download size={20} aria-hidden="true" />
                </a>
              )}
            </div>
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
