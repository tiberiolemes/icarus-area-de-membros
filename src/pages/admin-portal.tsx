import { useMutation } from "@tanstack/react-query";
import { Globe, House, LayoutTemplate, MapIcon } from "lucide-react";
import { cache, errorMessage, rpc } from "../api";
import { useBootstrap } from "../auth";
import { Action, Field, Form, Notice, QueryState, value } from "../ui";

/** Aba Portal público: interruptor, topo do catálogo e endereços. Nulo no salvar mantém o valor gravado. */
export function AdminPortal() {
  const boot = useBootstrap();
  const settings = boot.data?.settings;
  const enabled = settings?.portal_enabled ?? false;
  const refresh = async () => {
    void cache.invalidateQueries({ queryKey: ["app_public_context"] });
    await boot.refetch();
  };
  const toggle = useMutation({
    mutationFn: (next: boolean) => rpc("app_admin_save_portal", { p_enabled: next, p_title: null, p_subtitle: null }),
    onSuccess: refresh,
  });
  return (
    <QueryState query={boot}>
      {settings && <>
        <section className="settings-panel" data-tour="admin-settings-portal" aria-labelledby="portal-access">
          <header>
            <h2 id="portal-access"><Globe size={20} aria-hidden="true" /> Acesso de visitantes</h2>
          </header>
          <ul className="settings-modules">
            <li>
              <House size={20} aria-hidden="true" />
              <div>
                <h3 id="portal-enabled">Portal público</h3>
                <p id="portal-enabled-description">
                  Ligado, a página inicial passa a ser o catálogo aberto ao público, com a página de cada curso e as aulas de prévia. Desligado, a primeira tela continua sendo a de entrar.
                </p>
              </div>
              <span className="settings-module-state" data-on={enabled}>{enabled ? "Ligado" : "Desligado"}</span>
              {/* O erro aparece abaixo; false libera nova tentativa na hora. */}
              <Action bare keepFocus type="button" className="notification-switch" role="switch" aria-checked={enabled}
                aria-labelledby="portal-enabled" aria-describedby="portal-enabled-description"
                aria-disabled={toggle.isPending || boot.isFetching} busyLabel={<span aria-hidden="true" />}
                run={() => toggle.mutateAsync(!enabled).then(() => true, () => false)}>
                <span aria-hidden="true" />
              </Action>
            </li>
          </ul>
          {toggle.isError && (
            <Notice error>Não foi possível {toggle.variables ? "ligar" : "desligar"} o portal público. {errorMessage(toggle.error)}</Notice>
          )}
          <p className="settings-module-status" role="status">
            {toggle.isPending || (toggle.isSuccess && boot.isFetching) ? "Salvando…"
              : toggle.isSuccess ? `Portal público ${toggle.variables ? "ligado" : "desligado"}.` : ""}
          </p>
        </section>
        <section className="settings-panel" aria-labelledby="portal-top">
          <header>
            <h2 id="portal-top"><LayoutTemplate size={20} aria-hidden="true" /> Topo do catálogo</h2>
            <p>O título e a frase abrem o catálogo aberto ao público. O título também vai na imagem que aparece ao compartilhar o link do catálogo.</p>
          </header>
          <Form
            label="Salvar topo do catálogo"
            successMessage="Topo do catálogo salvo."
            onSave={async (data) => {
              const title = value(data, "portal_title"), subtitle = value(data, "portal_subtitle");
              // O servidor confere de novo; os limites contam caracteres, não unidades do JavaScript.
              if (!title || [...title].length > 80) throw new Error("Informe o título do topo, com até 80 caracteres.");
              if ([...subtitle].length > 200) throw new Error("A frase do topo tem até 200 caracteres.");
              await rpc("app_admin_save_portal", { p_enabled: null, p_title: title, p_subtitle: subtitle });
              await refresh();
            }}
          >
            <Field label="Título do topo" hint="Obrigatório, com até 80 caracteres.">
              <input name="portal_title" required autoComplete="off" defaultValue={settings.portal_title ?? "Cursos"} />
            </Field>
            <Field label="Frase do topo" hint="Opcional, com até 200 caracteres.">
              <input name="portal_subtitle" autoComplete="off" defaultValue={settings.portal_subtitle ?? ""} />
            </Field>
          </Form>
        </section>
        <section className="settings-panel" aria-labelledby="portal-addresses">
          <header>
            <h2 id="portal-addresses"><MapIcon size={20} aria-hidden="true" /> Endereços públicos</h2>
            <p>Com o portal ligado, o mapa do site lista para os buscadores o catálogo, os cursos e as aulas de prévia.</p>
          </header>
          <dl className="settings-roles">
            <div>
              <dt>Endereço do portal</dt>
              <dd>{location.origin}/<small>Para ver como um visitante, abra o endereço numa janela anônima.</small></dd>
            </div>
            <div><dt>Mapa do site</dt><dd>{location.origin}/sitemap.xml</dd></div>
          </dl>
          <Notice>Para o Google e as redes sociais verem as páginas, a instalação precisa encaminhar as rotas públicas para a Edge portal, como explica o guia de instalação.</Notice>
        </section>
      </>}
    </QueryState>
  );
}
