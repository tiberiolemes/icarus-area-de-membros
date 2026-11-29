// Gêmeas das frases da Edge portal (supabase/functions/portal/share.ts): mudar uma pede mudar a outra.
export const lessonCount = (count: number) => `${count} ${count === 1 ? "aula" : "aulas"}`;
export function courseDuration(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ""}` : `${minutes} min`;
}
const averageFormat = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** O servidor só manda a nota com 5 avaliações ou mais. */
export function ratingText(rating: { average: number; count: number }) {
  const average = averageFormat.format(rating.average), count = `${rating.count.toLocaleString("pt-BR")} avaliações`;
  return { visible: `${average} · ${count}`, spoken: `Nota ${average} de 5, ${count}` };
}
