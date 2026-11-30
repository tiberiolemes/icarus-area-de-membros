import type { QueryClient } from "@tanstack/react-query";

// Só as consultas que a Edge portal põe na ilha; outra chave (como a do bootstrap) nunca entra no cache por ela.
const seeded = ["app_public_context", "app_portal_catalog", "app_portal_course", "app_portal_lesson", "app_portal_shelf"];
/** Semeia o cache com a ilha `#portal-data` da Edge portal, para a primeira tela React já ter os dados do HTML. */
export function seedPortalData(doc: Document, client: QueryClient) {
  try {
    const { queries } = JSON.parse(doc.getElementById("portal-data")?.textContent ?? "");
    for (const [key, data] of queries) if (Array.isArray(key) && seeded.includes(key[0])) client.setQueryData(key, data);
  } catch {
    // Sem ilha ou com JSON inválido, a página busca os dados.
  }
}
/** Tira o conteúdo estático da Edge; a partir daí vale a página React. */
export function dropPortalStatic(doc: Document = document) {
  doc.getElementById("portal-static")?.remove();
  doc.getElementById("portal-data")?.remove();
}
/** O mesmo endereço público dentro da área de membros: `/` é a vitrine. */
export const memberPath = (pathname: string) => pathname === "/" ? "/app/cursos" : "/app" + pathname;
