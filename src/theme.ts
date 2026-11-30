import { useLayoutEffect } from "react";
import type { Profile } from "./api";

/**
 * Aplica o tema do perfil na raiz, de onde os tokens, a logo e as molduras o leem. Sem perfil carregado, a raiz fica como está.
 * O id aplica de novo depois da troca de conta, que volta a raiz ao claro; antes da pintura, para a tela não piscar.
 */
export function useProfileTheme(theme: Profile["theme"] | undefined, id: string | undefined) {
  useLayoutEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
  }, [theme, id]);
}
