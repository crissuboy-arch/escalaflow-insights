import { marked } from "marked";
import DOMPurify from "dompurify";

export function renderMarkdownSafe(md: string): string {
  const html = marked.parse(md ?? "", { async: false }) as string;
  if (typeof window === "undefined") return html;
  return DOMPurify.sanitize(html);
}

/** Markdown → plain text, for contexts that can't render HTML (PDF body text). */
export function stripMarkdown(md: string): string {
  return (md ?? "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*\*(.+?)\*\*\*/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/^[-*+]\s+/gm, "• ")
    .replace(/`(.+?)`/g, "$1")
    .replace(/\[(.+?)\]\(.+?\)/g, "$1");
}