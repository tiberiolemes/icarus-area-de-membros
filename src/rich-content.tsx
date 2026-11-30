import DOMPurify from "dompurify";

// Só DOMPurify: a página pública mostra o HTML rico sem carregar o editor (TipTap) de rich.tsx.
export const sanitizeRich = (content: string) =>
  DOMPurify.sanitize(content, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "strong",
      "b",
      "em",
      "i",
      "ul",
      "ol",
      "li",
      "h2",
      "h3",
      "blockquote",
      "a",
      "code",
      "pre",
    ],
    ALLOWED_ATTR: ["href", "title"],
    ALLOW_DATA_ATTR: false,
  });
export function RichContent({ content }: { content: string }) {
  return (
    <div
      className="prose"
      dangerouslySetInnerHTML={{ __html: sanitizeRich(content) }}
    />
  );
}
