import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import "./access-layout.css";
import { BrandImage, BrandLogo, brandAssetUrl, brandRatio, defaultLogo } from "./brand";
import { trimAccessText, type AccessScreen } from "./access-screen";

type Installation = {
  name?: string; logo_light?: string | null; logo_dark?: string | null; logo_light_ratio?: number | null; logo_dark_ratio?: number | null;
  brand_color?: string; portal_enabled?: boolean;
};
type LogoOverride = { src: string; ratio?: number } | null;

/** Logo da instalação nas molduras públicas; `override` é a logo exclusiva da tela de acesso, que vale nos dois temas. */
export function InstallationLogo({ context, override }: { context?: Installation; override?: LogoOverride }) {
  const name = context?.name || "Icarus";
  if (override) return <BrandImage src={override.src} alt={name} ratio={override.ratio} />;
  return (
    <BrandLogo light={brandAssetUrl(context?.logo_light)} dark={brandAssetUrl(context?.logo_dark)} name={name}
      ratios={{ light: brandRatio(context?.logo_light_ratio), dark: brandRatio(context?.logo_dark_ratio) }}
      fallback={name === "Icarus" ? <img src={defaultLogo} alt="Icarus" width="244" height="64" />
        : <strong className="installation-name" title={name}>{name}</strong>} />
  );
}

/** Cor da marca dos fundos da tela de acesso; fora do formato, preto. A mesma na tela e na prévia do painel. */
export const accessColor = (context?: Installation) => /^#[0-9a-f]{6}$/i.test(context?.brand_color ?? "") ? context!.brand_color! : "#000000";

/** A logo da tela de acesso, que leva ao catálogo com o portal ligado e à entrada sem ele. A mesma na tela e na prévia. */
export function AccessBrand({ context, override }: { context?: Installation; override?: LogoOverride }) {
  const name = context?.name || "Icarus";
  return (
    <Link to={context?.portal_enabled ? "/" : "/entrar"} aria-label={`${name}, início`}
      className={["access-brand", name !== "Icarus" && "public-installation-name"].filter(Boolean).join(" ")}>
      <InstallationLogo context={context} override={override} />
    </Link>
  );
}

/**
 * Moldura das telas de entrar, a mesma da prévia do painel (`preview`, sem o `main` da página).
 * O Clássico é a tela de antes: logo e Central de ajuda no topo, Termos e Privacidade no rodapé.
 * Nos outros, a logo e os links ficam no formulário; o `main` vem antes do lado visual e o CSS decide a posição.
 */
export function AccessLayout({ screen, color, imageUrl, logo, help = false, preview = false, children }: {
  screen: AccessScreen;
  color: string;
  imageUrl: string | null;
  logo: ReactNode;
  /** Central de ajuda ligada nos módulos. */
  help?: boolean;
  preview?: boolean;
  children: ReactNode;
}) {
  const Panel = preview ? "div" : "main", id = preview ? undefined : "main";
  const helpLink = help && <Link to="/ajuda">Central de ajuda</Link>;
  const legal = <><Link to="/termos">Termos de uso</Link><Link to="/privacidade">Privacidade</Link></>;
  const title = trimAccessText(screen.title), description = trimAccessText(screen.description);
  const style = { "--access-color": color, backgroundImage: screen.background === "image" && imageUrl ? `url("${imageUrl}")` : undefined } as CSSProperties;
  return (
    <div className="access-screen" data-layout={screen.layout} data-flipped={screen.flipped} data-text={screen.text_color}>
      {screen.layout === "classic" ? (
        <div className="public-layout">
          <header className="public-top">{logo}{helpLink}</header>
          <Panel id={id} className="public-main"><div className="access">{children}</div></Panel>
          <footer>{legal}</footer>
        </div>
      ) : (
        <div className="access-stage">
          <Panel id={id} className="access-panel">
            <div className="access">
              <div className="access-logo">{logo}</div>
              {children}
              <nav className="access-platform" aria-label="Links da plataforma">{helpLink}{legal}</nav>
            </div>
          </Panel>
          <aside className="access-visual access-bg" data-background={screen.background} style={style}
            aria-hidden={!title && !description ? true : undefined}>
            {title && <p className="access-visual-title">{title}</p>}
            {description && <p className="access-visual-description">{description}</p>}
          </aside>
        </div>
      )}
    </div>
  );
}
