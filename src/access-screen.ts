// Sem React: a demonstração também importa estas regras.
export type AccessLayoutName = "classic" | "modern" | "split" | "full" | "floating";
export type AccessBackground = "default" | "rings" | "grid" | "lines" | "dots" | "checker" | "mosaic" | "gradient" | "image";
export type AccessScreen = {
  layout: AccessLayoutName;
  flipped: boolean;
  title: string;
  description: string;
  text_color: "black" | "white";
  background: AccessBackground;
  background_path: string | null;
  logo_path: string | null;
  logo_ratio: number | null;
};

export const accessLayouts: readonly (readonly [AccessLayoutName, string])[] = [
  ["classic", "Clássico"], ["modern", "Moderno"], ["split", "Tela dividida"], ["full", "Tela cheia"], ["floating", "Flutuante"],
];
export const accessBackgrounds: readonly (readonly [Exclude<AccessBackground, "image">, string])[] = [
  ["default", "Padrão"], ["rings", "Anéis"], ["grid", "Grade"], ["lines", "Linhas"], ["dots", "Pontos"],
  ["checker", "Xadrez"], ["mosaic", "Mosaico"], ["gradient", "Gradiente"],
];
export const classicScreen: AccessScreen = {
  layout: "classic", flipped: false, title: "", description: "", text_color: "white", background: "default",
  background_path: null, logo_path: null, logo_ratio: null,
};

const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const backgroundPath = new RegExp(`^access/background-${uuid}\\.(png|jpg|webp)$`);
const logoPath = new RegExp(`^access/logo-${uuid}\\.(png|webp|svg)$`);
const isLayout = (value: unknown): value is AccessLayoutName => accessLayouts.some(([key]) => key === value);
const isBackground = (value: unknown): value is AccessBackground => value === "image" || accessBackgrounds.some(([key]) => key === value);

/** Apara como o banco (btrim com os espaços \p{Zs}, tabulação e quebras de linha); as quebras do meio ficam. */
export const trimAccessText = (text: string) => text.replace(/^[\p{Zs}\n\r\t]+|[\p{Zs}\n\r\t]+$/gu, "");

/** Personalização vinda do contexto público; sem ela, ou com layout desconhecido, a tela de antes (Clássico). */
export function readAccessScreen(value: unknown): AccessScreen {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  if (!isLayout(raw.layout)) return classicScreen;
  const background_path = typeof raw.background_path === "string" && backgroundPath.test(raw.background_path) ? raw.background_path : null;
  const background = isBackground(raw.background) ? raw.background : classicScreen.background;
  return {
    layout: raw.layout,
    flipped: typeof raw.flipped === "boolean" ? raw.flipped : classicScreen.flipped,
    title: typeof raw.title === "string" ? raw.title : classicScreen.title,
    description: typeof raw.description === "string" ? raw.description : classicScreen.description,
    text_color: raw.text_color === "black" || raw.text_color === "white" ? raw.text_color : classicScreen.text_color,
    background: background === "image" && !background_path ? "default" : background,
    background_path,
    logo_path: typeof raw.logo_path === "string" && logoPath.test(raw.logo_path) ? raw.logo_path : null,
    logo_ratio: typeof raw.logo_ratio === "number" && raw.logo_ratio >= 1 / 4096 && raw.logo_ratio <= 4096 ? raw.logo_ratio : null,
  };
}

/** As recusas de app_access_screen_commit, na mesma ordem; `newImage` é a imagem de fundo escolhida e ainda não enviada. */
export function accessScreenProblem(screen: AccessScreen, newImage = false): string | null {
  if (!isLayout(screen.layout)) return "Escolha um dos layouts da tela de acesso.";
  if (screen.text_color !== "black" && screen.text_color !== "white") return "Escolha preto ou branco para o título e a descrição.";
  if (!isBackground(screen.background)) return "Escolha um dos planos de fundo.";
  if ([...trimAccessText(screen.title)].length > 100) return "O título de destaque tem até 100 caracteres.";
  if ([...trimAccessText(screen.description)].length > 300) return "A descrição tem até 300 caracteres.";
  if (screen.background === "image" && !screen.background_path && !newImage) return "Envie a imagem do plano de fundo.";
  return null;
}
