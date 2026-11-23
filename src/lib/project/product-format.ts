export type ProductFormat = "ebook" | "curso" | "desafio" | "protocolo" | "aplicativo";

export const PRODUCT_FORMAT_LABEL: Record<ProductFormat, string> = {
  ebook: "eBook",
  curso: "Curso",
  desafio: "Desafio",
  protocolo: "Protocolo",
  aplicativo: "Aplicativo",
};

/**
 * Additive metadata stored on `projects.meta` for the chosen format. Never
 * changes `projects.mode` (stays "combo") so existing tab/module behavior is
 * untouched. "aplicativo" never claims automatic generation — Craft Anything
 * runs as a local binary/MCP tool, not a hosted API this backend can call.
 */
export function buildFormatMeta(format: ProductFormat): Record<string, unknown> {
  const meta: Record<string, unknown> = { format, formatLabel: PRODUCT_FORMAT_LABEL[format] };
  if (format === "aplicativo") {
    meta.appBuild = {
      status: "requires_local_tool",
      tool: "craft-anything",
      note: "Geração de app requer execução local do Craft Anything (CLI/MCP) — não é automática nesta versão.",
    };
  }
  return meta;
}
