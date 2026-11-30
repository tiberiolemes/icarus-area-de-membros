// Sem React: a demonstração também importa estas regras.

/** Apara como o banco: os espaços \p{Zs} de app_admin_save_portal. Em Como começar (`multiline`), também tabulação e
 * quebras de linha nas pontas, com \r\n virando \n; as quebras do meio ficam. */
export const trimShelfText = (text: string, multiline = false) => multiline
  ? text.replaceAll("\r\n", "\n").replace(/^[\p{Zs}\t\n\r]+|[\p{Zs}\t\n\r]+$/gu, "")
  : text.replace(/^\p{Zs}+|\p{Zs}+$/gu, "");

/** Ordem alfabética das categorias, a mesma no filtro da página e no painel (o banco ordena pela colação dele). */
export const byShelfName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name, "pt-BR");
