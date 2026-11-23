// Real HTTP connector to the deployed PageForge AI service
// (https://pageforge-ai-woad.vercel.app), a separate repo/deployment —
// not code running inside ScalaFlow. Calls its public POST /api/generate
// (step:"full", the same one-shot mode its own builder UI falls back to).
// No auth is required by that endpoint; it is gated server-side by
// PageForge's own AI provider key, not by anything ScalaFlow sends.
const DEFAULT_BASE_URL = "https://pageforge-ai-woad.vercel.app";

export class PageForgeError extends Error {}

export interface PageForgeBrief {
  projectName?: string;
  productName?: string;
  description?: string;
  niche?: string;
  audience?: string;
  offer?: string;
  mechanism?: string;
  pains?: string[];
  benefits?: string[];
  cta?: string;
  language?: string;
}

function pageForgeBaseUrl(): string {
  return (process.env.PAGEFORGE_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function parseNdjson(text: string): Record<string, unknown> | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  let last: Record<string, unknown> | null = null;
  for (const line of lines) {
    try {
      const parsed = JSON.parse(line);
      if (parsed && typeof parsed === "object") last = parsed as Record<string, unknown>;
    } catch {
      // partial/corrupt line — ignore, keep the last valid one
    }
  }
  return last;
}

export async function callPageForge(
  brief: PageForgeBrief,
  opts?: { timeoutMs?: number },
): Promise<{ html: string }> {
  const baseUrl = pageForgeBaseUrl();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts?.timeoutMs ?? 55000);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ brief, step: "full" }),
      signal: controller.signal,
    });
  } catch (e) {
    throw new PageForgeError(
      `Falha ao conectar ao PageForge (${baseUrl}): ${e instanceof Error ? e.message : String(e)}`,
    );
  } finally {
    clearTimeout(timeout);
  }

  const text = await res.text();
  if (!res.ok) {
    throw new PageForgeError(`PageForge respondeu ${res.status}: ${text.slice(0, 300)}`);
  }

  const last = parseNdjson(text);
  if (!last) throw new PageForgeError("PageForge não retornou nenhuma resposta válida.");
  if (last.t === "error") {
    throw new PageForgeError(String(last.error ?? "Erro desconhecido do PageForge"));
  }
  if (last.t !== "done" || typeof last.html !== "string" || !last.html.trim()) {
    throw new PageForgeError("PageForge não retornou HTML válido.");
  }
  return { html: last.html };
}
