import { useCallback, useEffect, useRef, useState } from "react";
import { AppWindow, FileText, Globe, ImageUp, PaintBucket, Palette } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { cache, client, edge, rpc } from "../api";
import { useAuth, useBootstrap } from "../auth";
import { clearDraft, draftStorageKey, type SavedDraft } from "../draft";
import { Dropzone } from "../dropzone";
import { acceptOf, BrandImage, BrandLogo, brandAssetUrl, brandRatio, checkImageFile, defaultIcon, defaultLogo, whiteContrast, type AssetPreview, type AssetVariant } from "../brand";
import { Action, DraftNotice, Field, Form, Notice, QueryState, useDraft } from "../ui";
import "./admin-brand.css";

type NameDraft = { name: string; revision: number | null };
const nameFields = (draft: NameDraft): SavedDraft["fields"] => [
  ["installation_name", draft.name], ["revision", String(draft.revision ?? "")],
];
type NameSave = { name: string; revision: number; saved: boolean };
type Variant = "light" | "dark" | "icon";

export const logoHint = "SVG, PNG ou WebP · até 500 KB · PNG e WebP com pelo menos 240 × 60 px, de preferência com fundo transparente";
const assetCopy: Record<AssetVariant, { title: string; noun: string; preview: string; current: string; use: string; empty: string; hint: string; confirm: string; saved: string; removed: string }> = {
  light: {
    title: "Logo colorida", noun: "logo colorida", preview: "Prévia da logo colorida", current: "Logo colorida atual",
    use: "Para fundo claro. Aparece no tema claro, nas telas de entrada e no certificado.",
    empty: "Nenhuma logo enviada.", hint: logoHint,
    confirm: "Remover a logo colorida? O tema claro, as telas de entrada e o certificado deixam de mostrar a sua logo.",
    saved: "Logo colorida salva.", removed: "Logo colorida removida.",
  },
  dark: {
    title: "Logo branca", noun: "logo branca", preview: "Prévia da logo branca", current: "Logo branca atual",
    use: "Para fundo escuro. Aparece no tema escuro; sem ela, a colorida vale nos dois temas.",
    empty: "Nenhuma logo enviada. O tema escuro usa a colorida, se houver.", hint: logoHint,
    confirm: "Remover a logo branca? O tema escuro passa a usar a logo colorida, se houver.",
    saved: "Logo branca salva.", removed: "Logo branca removida.",
  },
  icon: {
    title: "Ícone (favicon)", noun: "ícone", preview: "Prévia do ícone", current: "Ícone atual",
    use: "Aparece na aba do navegador e no atalho da tela inicial do celular, em todas as telas, inclusive antes do login.",
    empty: "Usando o ícone padrão do Icarus.", hint: "SVG ou PNG quadrado · até 500 KB · PNG com pelo menos 180 × 180 px",
    confirm: "Remover o ícone? As abas voltam ao ícone padrão do Icarus.",
    saved: "Ícone salvo.", removed: "Ícone removido.",
  },
  signature: {
    title: "Assinatura", noun: "assinatura", preview: "Prévia da assinatura", current: "Assinatura atual",
    use: "Aparece acima do nome do responsável no certificado: na tela, na verificação pública e no PNG e PDF. Certificados já emitidos mantêm a assinatura da emissão. A imagem fica pública: envie uma rubrica feita para certificados, não a assinatura de contratos.",
    empty: "Nenhuma assinatura enviada.", hint: "PNG com fundo transparente · até 500 KB · mínimo de 200 × 60 px e máximo de 2000 px de cada lado, recomendado 600 × 200 px",
    confirm: "Remover a assinatura? Os próximos certificados saem sem a imagem; os já emitidos mantêm a deles.",
    saved: "Assinatura salva.", removed: "Assinatura removida.",
  },
};

const refreshBrand = () => Promise.all([
  cache.invalidateQueries({ queryKey: ["bootstrap"] }),
  cache.invalidateQueries({ queryKey: ["app_public_context"] }),
]);

const swatches = [
  ["Preto", "#000000"], ["Grafite", "#1f2937"], ["Azul", "#1d4ed8"], ["Verde", "#047857"], ["Vermelho", "#b91c1c"], ["Roxo", "#6d28d9"],
] as const;
const colorFormat = /^#[0-9a-f]{6}$/;
const contrastRefusal = "Escolha uma cor mais escura. O texto branco precisa de contraste de pelo menos 4,5:1.";
// Corta a segunda casa em vez de arredondar: 4,48 apareceria como 4,5 ao lado da recusa.
const contrastLabel = (contrast: number) => (Math.floor(contrast * 10) / 10).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const trimmedName = (name: string) => name.replace(/^\p{Zs}+|\p{Zs}+$/gu, "");
const visibleName = /[^\p{Zs}\p{Default_Ignorable_Code_Point}\u2800]/u;
const invalidName = /[\u0000-\u001F\u007F-\u009F\u061C\u200E-\u200F\u2028-\u202E\u2066-\u2069\uD800-\uDFFF]/u;

export function AdminBrand() {
  const bootstrap = useBootstrap();
  const { session } = useAuth();
  const name = bootstrap.data?.settings.name;
  const revision = bootstrap.data?.settings.name_revision;
  const logos = { light: brandAssetUrl(bootstrap.data?.settings.logo_light), dark: brandAssetUrl(bootstrap.data?.settings.logo_dark), icon: brandAssetUrl(bootstrap.data?.settings.icon) };
  const ratios = { light: brandRatio(bootstrap.data?.settings.logo_light_ratio), dark: brandRatio(bootstrap.data?.settings.logo_dark_ratio) };
  const savedColor = bootstrap.data?.settings.brand_color;
  const color = typeof savedColor === "string" && colorFormat.test(savedColor) ? savedColor : "#000000";
  return (
    <QueryState query={bootstrap}>
      {bootstrap.data && session && (typeof name === "string" && typeof revision === "number" ? (
        <BrandEditor key={session.access_token} actorId={session.user.id} token={session.access_token} name={name} revision={revision} logos={logos} ratios={ratios} color={color} />
      ) : <Notice error>A edição da marca está indisponível nesta versão da instalação.</Notice>)}
    </QueryState>
  );
}

/** Imagem da marca ou assinatura do curso: prévia, salvar, trocar e remover pela Edge upload, em AJAX. */
export function AssetCard({ variant, saved, savedRatio, draft: controlled, onDraft: setControlled, courseId, onChanged = refreshBrand }: {
  variant: AssetVariant;
  saved: string | null;
  savedRatio?: number;
  draft?: AssetPreview;
  onDraft?: (preview?: AssetPreview) => void;
  courseId?: string;
  onChanged?: () => Promise<unknown> | void;
}) {
  const copy = assetCopy[variant];
  const [own, setOwn] = useState<AssetPreview>();
  const draft = setControlled ? controlled : own;
  const onDraft = setControlled ?? setOwn;
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [chosen, setChosen] = useState<File>();
  const [removed, setRemoved] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.url); }, [draft]);
  useEffect(() => () => { latest.current++; }, []);

  async function choose(file?: File) {
    // Só a última escolha vale: a validação de um arquivo já trocado é descartada.
    const pick = ++latest.current;
    setChosen(file);
    setError("");
    setRemoved(false);
    onDraft(undefined);
    setChecking(Boolean(file));
    if (!file) return;
    try {
      const preview = await checkImageFile(file, variant);
      if (pick === latest.current) onDraft(preview);
      else URL.revokeObjectURL(preview.url);
    } catch (failure) {
      if (pick !== latest.current) return;
      if (input.current) input.current.value = "";
      setError(failure instanceof Error ? failure.message : "Não foi possível ler esta imagem.");
    } finally {
      if (pick === latest.current) setChecking(false);
    }
  }

  return (
    <section className="brand-logo-card" data-variant={variant} aria-labelledby={`brand-asset-${variant}`}>
      <h3 id={`brand-asset-${variant}`}>{copy.title}</h3>
      <p>{copy.use}</p>
      <div className="brand-logo-stage" data-theme={variant === "dark" ? "dark" : "light"}>
        {draft || saved
          ? <BrandImage src={draft?.url ?? saved!} alt={draft ? copy.preview : copy.current} ratio={draft?.ratio ?? savedRatio} />
          : <span>{copy.empty}</span>}
      </div>
      {checking && <p role="status">Preparando a prévia…</p>}
      {draft?.warnings.map((warning) => <Notice key={warning}>{warning}</Notice>)}
      <Form
        key={formVersion}
        label={`Salvar ${copy.noun}`}
        successMessage={copy.saved}
        submitDisabled={!draft}
        secondaryAction={draft && (
          <button type="button" onClick={() => { latest.current++; onDraft(undefined); setFormVersion(formVersion + 1); }}>Cancelar</button>
        )}
        onSave={async (data, form) => {
          const body = new FormData();
          body.set("kind", "brand-asset");
          body.set("variant", variant);
          if (courseId) body.set("course_id", courseId);
          body.set("file", data.get("file") as File);
          await edge("upload", body);
          form.reset();
          onDraft(undefined);
          await onChanged();
        }}
      >
        <Dropzone label={`${saved ? "Trocar" : "Escolher"} ${copy.noun}`} hint={copy.hint} name="file" accept={acceptOf(variant)}
          inputRef={input} fileName={draft || checking ? chosen?.name : undefined} fileSize={draft || checking ? chosen?.size : undefined}
          onFile={(file) => void choose(file)} />
        {error && <Notice error>{error}</Notice>}
      </Form>
      {saved && !draft && !checking && (
        <Action confirm={copy.confirm} run={async () => {
          await edge("upload", { action: "brand-asset-remove", variant, ...(courseId ? { course_id: courseId } : {}) });
          await onChanged();
          setRemoved(true);
        }}>Remover {copy.noun}</Action>
      )}
      {removed && <p role="status">{copy.removed}</p>}
    </section>
  );
}

/** Cor de fundo da imagem de compartilhamento, com o texto branco por cima; o servidor repete as duas recusas. */
function BrandColor({ saved }: { saved: string }) {
  const [color, setColor] = useState(saved);
  const { hash } = useLocation();
  const section = useRef<HTMLElement>(null), input = useRef<HTMLInputElement>(null);
  // Vindo de Tela de acesso: no quadro seguinte, depois de o RouteFocus focar o título da página.
  useEffect(() => {
    if (hash !== "#cor-da-marca") return;
    const frame = requestAnimationFrame(() => {
      section.current?.scrollIntoView({ block: "start" });
      input.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  const code = color.trim().toLowerCase();
  const valid = colorFormat.test(code);
  const contrast = valid ? whiteContrast(code) : 0;
  const shown = valid ? code : saved;
  return (
    <section ref={section} id="cor-da-marca" className="settings-panel" aria-labelledby="brand-color-title">
      <header>
        <h2 id="brand-color-title"><PaintBucket size={20} aria-hidden="true" /> Cor da marca</h2>
        <p>É o fundo da imagem que aparece ao compartilhar o link do catálogo ou de um curso, com a logo branca, ou o nome da instalação, e os textos em branco. Também colore os planos de fundo da tela de acesso.</p>
      </header>
      <Form
        label="Salvar cor"
        draft={false}
        successMessage="Cor da marca salva."
        onSave={async () => {
          if (!valid) throw new Error("Use uma cor no formato #RRGGBB.");
          if (contrast < 4.5) throw new Error(contrastRefusal);
          await rpc("app_admin_save_brand_color", { p_color: code });
          await refreshBrand();
        }}
      >
        <div className="brand-swatches" role="radiogroup" aria-label="Amostras de cor">
          {swatches.map(([label, hex]) => (
            <label key={hex} className="brand-swatch">
              <input type="radio" name="brand_swatch" value={hex} checked={code === hex} onChange={() => setColor(hex)} />
              <span style={{ background: hex }} aria-hidden="true" />
              {label}
            </label>
          ))}
        </div>
        <div className="brand-color-fields">
          <Field label="Código da cor" hint="No formato #RRGGBB, como #1d4ed8.">
            <input ref={input} name="brand_color" autoComplete="off" spellCheck={false} value={color} onChange={(event) => setColor(event.currentTarget.value)} />
          </Field>
          <Field label="Escolher no seletor">
            <input type="color" value={shown} onChange={(event) => setColor(event.currentTarget.value)} />
          </Field>
          <div className="brand-color-sample" style={{ background: shown }} aria-hidden="true">Aa</div>
        </div>
        <div className="brand-color-contrast" aria-live="polite">
          {valid && <p>Contraste do texto branco de {contrastLabel(contrast)}:1</p>}
          {valid && contrast < 4.5 && <p className="field-error">{contrastRefusal}</p>}
        </div>
      </Form>
    </section>
  );
}

function BrandEditor({ actorId, token, name, revision, logos, ratios, color }: { actorId: string; token: string; name: string; revision: number; logos: Record<Variant, string | null>; ratios: { light?: number; dark?: number }; color: string }) {
  const [logoDrafts, setLogoDrafts] = useState<Partial<Record<Variant, AssetPreview>>>({});
  const shown = {
    light: logoDrafts.light?.url ?? logos.light,
    dark: logoDrafts.dark?.url ?? logos.dark,
    ratios: { light: logoDrafts.light?.ratio ?? ratios.light, dark: logoDrafts.dark?.ratio ?? ratios.dark },
  };
  const shownIcon = logoDrafts.icon?.url ?? logos.icon ?? defaultIcon;
  const label = "Salvar nome";
  const legacyKey = draftStorageKey(actorId, "installation-name");
  const readPublished = useCallback(() => nameFields({ name, revision }), [name, revision]);
  const localDraft = useDraft(label, undefined, readPublished);
  const [draft, setDraft] = useState<NameDraft | null>(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(legacyKey) ?? "null");
      if (typeof stored?.name !== "string") return null;
      return { name: stored.name, revision: Number.isInteger(stored.revision) ? stored.revision : null };
    } catch {
      return null;
    }
  });
  const shownName = (draft && trimmedName(draft.name)) || name;
  const [formVersion, setFormVersion] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  function restoreFocus() {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) input.current?.focus();
    });
  }

  function preserve(next: NameDraft | null) {
    setDraft(next);
    if (next) localDraft.schedule(() => nameFields(next));
    else {
      localDraft.discard();
      clearDraft(legacyKey);
    }
  }

  return (
    <>
      <section className="settings-panel brand-domain" aria-labelledby="brand-domain-title">
        <header>
          <h2 id="brand-domain-title"><Globe size={20} aria-hidden="true" /> Domínio da plataforma</h2>
          <p>O endereço público, o DNS e o certificado HTTPS são configurados na implantação.</p>
        </header>
      </section>
      <div className="brand-workspace" data-tour="admin-settings-brand">
        <div className="brand-column">
          <section className="settings-panel" aria-labelledby="brand-identity-title">
            <header>
              <h2 id="brand-identity-title"><Palette size={20} aria-hidden="true" /> Identidade da plataforma</h2>
              {draft && <p>Nome publicado <strong dir="auto">{name}</strong></p>}
            </header>
            <Form
              key={formVersion}
              label={label}
              draft={false}
              successMessage="Nome da instalação salvo."
              onDone={restoreFocus}
              secondaryAction={draft && (
                <button type="button" onClick={() => {
                  preserve(null);
                  setFormVersion(formVersion + 1);
                  restoreFocus();
                }}>Descartar rascunho</button>
              )}
              onSave={async (data, form) => {
                const proposed = trimmedName(String(data.get("installation_name") ?? ""));
                if (!visibleName.test(proposed) || invalidName.test(proposed) || Array.from(proposed).length > 80) {
                  throw new Error("Informe um nome de instalação visível, com até 80 caracteres e sem controles de formatação.");
                }
                const bootstrapFilter = { queryKey: ["bootstrap", actorId], exact: true };
                const bootstrap = cache.getQueryCache();
                const original = bootstrap.find(bootstrapFilter);
                const result = await rpc<NameSave>("app_admin_save_installation_name", {
                  p_name: proposed,
                  p_expected_revision: draft ? draft.revision : revision,
                });
                // Read back with the active session because this response may belong to a previous one.
                void cache.invalidateQueries({ queryKey: ["app_public_context"] });
                await cache.invalidateQueries({ queryKey: ["bootstrap"] });
                const { data: auth } = await client().auth.getSession();
                if (auth.session?.access_token !== token || !form.isConnected || bootstrap.find(bootstrapFilter) !== original) return;
                if (!result.saved) {
                  preserve({ name: draft?.name ?? proposed, revision: result.revision });
                  throw new Error("O nome publicado mudou em outra sessão. Revise o rascunho e salve novamente para substituí-lo.");
                }
                preserve(null);
              }}
            >
              {localDraft.pending && <DraftNotice draft={localDraft.pending} onDiscard={() => preserve(null)} onRecover={() => {
                const stored = Object.fromEntries(localDraft.pending?.fields ?? []);
                const revision = Number(stored.revision);
                if (typeof stored.installation_name !== "string") {
                  localDraft.discard();
                  return;
                }
                setDraft({
                  name: stored.installation_name,
                  revision: stored.revision && Number.isSafeInteger(revision) ? revision : null,
                });
                input.current?.dispatchEvent(new Event("input", { bubbles: true }));
                localDraft.hide();
              }} />}
              <Field label="Nome da instalação" hint="Até 80 caracteres. O nome fica visível ao público após salvar.">
                <input
                  ref={input}
                  name="installation_name"
                  autoComplete="off"
                  required
                  value={draft?.name ?? name}
                  onChange={(event) => preserve({ name: event.currentTarget.value, revision: draft ? draft.revision : revision })}
                />
              </Field>
            </Form>
          </section>
          <section className="settings-panel" aria-labelledby="brand-logo-title">
            <header>
              <h2 id="brand-logo-title"><ImageUp size={20} aria-hidden="true" /> Logo da plataforma</h2>
              <p>Envie a versão colorida, para fundo claro, e a branca, para fundo escuro. A logo substitui a do Icarus em toda a plataforma, inclusive nas telas de entrada.</p>
            </header>
            {!logos.light && logos.dark && (
              <Notice>Envie também a logo colorida. Sem ela, o tema claro, as telas de entrada e o certificado não mostram a sua logo.</Notice>
            )}
            <div className="brand-logos">
              {(["light", "dark"] as const).map((variant) => (
                <AssetCard key={variant} variant={variant} saved={logos[variant]} savedRatio={ratios[variant]} draft={logoDrafts[variant]}
                  onDraft={(url) => setLogoDrafts((current) => ({ ...current, [variant]: url }))} />
              ))}
            </div>
          </section>
          <BrandColor saved={color} />
          <section className="settings-panel" aria-labelledby="brand-icon-title">
            <header>
              <h2 id="brand-icon-title"><AppWindow size={20} aria-hidden="true" /> Ícone da plataforma</h2>
              <p>O favicon substitui o ícone do Icarus nas abas e nos atalhos. A assinatura do certificado fica em Configurações → Certificado.</p>
            </header>
            <AssetCard variant="icon" saved={logos.icon} savedRatio={1} draft={logoDrafts.icon}
              onDraft={(preview) => setLogoDrafts((current) => ({ ...current, icon: preview }))} />
          </section>
          <section className="settings-panel brand-legal" aria-labelledby="brand-legal-title">
            <header>
              <h2 id="brand-legal-title"><FileText size={20} aria-hidden="true" /> Textos legais</h2>
              <p>Edite os Termos de Uso e a Política de Privacidade por versão. Os aceites ficam vinculados ao documento vigente em cada operação.</p>
            </header>
            <Link className="button" to="?aba=legal">Gerenciar documentos legais</Link>
          </section>
        </div>
        <section className="settings-panel brand-preview" aria-labelledby="brand-preview-title">
          <header>
            <h2 id="brand-preview-title">Prévia da identidade</h2>
            <p>Confira a marca nos dois temas antes de salvar. O PNG e o PDF do certificado têm fundo claro.</p>
          </header>
          <div className="brand-samples">
            {(["light", "dark"] as const).map((tone) => (
              <div key={tone} className="brand-sample" data-theme={tone}>
                <span>{tone === "light" ? "Tema claro" : "Tema escuro"}</span>
                <strong dir="auto">{shownName}</strong>
                <dl className="brand-preview-sizes">
                  {[
                    ["rail", "Menu lateral"], ["drawer", "Gaveta"], ["mobile", "Topo no celular"],
                    ["public", "Telas públicas"], ["admin", "Topo do painel"], ["certificate", "Certificado na tela"],
                    ...(tone === "light" ? [["export", "Certificado em PNG e PDF"]] : []),
                  ].map(([slot, label]) => (
                    <div key={slot} data-brand-slot={slot}>
                      <dt>{label}</dt>
                      <dd><BrandLogo {...shown} name={shownName}
                        fallback={shownName === "Icarus" ? <img src={defaultLogo} alt="Icarus" width="244" height="64" />
                          : <span className="installation-name" title={shownName}>{shownName}</span>} /></dd>
                    </div>
                  ))}
                  <div data-brand-slot="icon">
                    <dt>Aba do navegador</dt>
                    <dd><BrandImage src={shownIcon} alt="Ícone da plataforma" ratio={1} /></dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
