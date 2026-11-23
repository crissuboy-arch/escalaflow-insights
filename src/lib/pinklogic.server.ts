// Real HTTP connector to the deployed PINK-LOGIC service
// (https://pink-logic.vercel.app), a separate repo/deployment. Calls its
// POST /api/carousel/render, which returns a real rendered PNG (1080x1080).
// That endpoint requires `Authorization: Bearer <token>` — either a
// Pink Logic user session, or PINK_LOGIC_SERVICE_KEY (its own
// server-to-server credential, documented in that repo for
// "Athena/MCP" callers). Fail-closed: without the key configured, this
// never calls the network and never pretends to succeed.
const DEFAULT_BASE_URL = "https://pink-logic.vercel.app";

export class PinkLogicError extends Error {}

export interface CarouselItem {
  title?: string;
  body?: string;
}

export interface CarouselRenderInput {
  title: string;
  items?: CarouselItem[];
  footer?: string;
  handle?: string;
  counter?: string;
}

function pinkLogicBaseUrl(): string {
  return (process.env.PINK_LOGIC_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function pinkLogicServiceKey(): string {
  return (process.env.PINK_LOGIC_SERVICE_KEY || "").trim();
}

export function isPinkLogicConfigured(): boolean {
  return pinkLogicServiceKey().length >= 32;
}

export async function renderPinkLogicCarouselSlide(
  input: CarouselRenderInput,
  opts?: { timeoutMs?: number },
): Promise<{ imageDataUrl: string }> {
  const key = pinkLogicServiceKey();
  if (!key) {
    throw new PinkLogicError(
      "PINK_LOGIC_SERVICE_KEY não configurada no servidor — nenhuma chamada é feita sem ela.",
    );
  }
  const baseUrl = pinkLogicBaseUrl();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts?.timeoutMs ?? 30000);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api/carousel/render`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
  } catch (e) {
    throw new PinkLogicError(
      `Falha ao conectar ao Pink Logic (${baseUrl}): ${e instanceof Error ? e.message : String(e)}`,
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    let message = `Pink Logic respondeu ${res.status}`;
    try {
      const body = (await res.json()) as { error?: unknown };
      if (body?.error) {
        message += `: ${typeof body.error === "string" ? body.error : JSON.stringify(body.error)}`;
      }
    } catch {
      // resposta sem corpo JSON — mantém só o status
    }
    throw new PinkLogicError(message);
  }

  const buf = await res.arrayBuffer();
  if (!buf.byteLength) throw new PinkLogicError("Pink Logic não retornou nenhuma imagem.");
  const base64 = Buffer.from(buf).toString("base64");
  return { imageDataUrl: `data:image/png;base64,${base64}` };
}
