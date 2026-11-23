import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { callPageForge, PageForgeError } from "./pageforge.server";

function ndjsonResponse(lines: unknown[], status = 200) {
  const body = lines.map((l) => JSON.stringify(l)).join("\n");
  return {
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(body),
  } as Response;
}

describe("callPageForge", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("devolve o html real quando o PageForge termina com t:done", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
      ndjsonResponse([{ t: "progress", chars: 100 }, { t: "done", ok: true, html: "<html>real</html>" }]),
    );
    const r = await callPageForge({ productName: "Produto X" });
    expect(r.html).toBe("<html>real</html>");
  });

  it("chama exatamente /api/generate com step:full e o brief enviado, sem header de auth", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
      ndjsonResponse([{ t: "done", ok: true, html: "<html>x</html>" }]),
    );
    await callPageForge({ productName: "Produto X", niche: "fitness" });
    const [url, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(url)).toMatch(/\/api\/generate$/);
    expect(init.method).toBe("POST");
    const sentBody = JSON.parse(init.body as string);
    expect(sentBody.step).toBe("full");
    expect(sentBody.brief.productName).toBe("Produto X");
    expect(init.headers.authorization).toBeUndefined();
  });

  it("lança PageForgeError real quando o servidor responde t:error — nunca finge sucesso", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
      ndjsonResponse([{ t: "error", code: "PROVIDER_KEY_MISSING", error: "chave ausente" }]),
    );
    await expect(callPageForge({ productName: "X" })).rejects.toThrow(PageForgeError);
    await expect(callPageForge({ productName: "X" })).rejects.toThrow(/chave ausente/);
  });

  it("lança PageForgeError em HTTP não-2xx, incluindo o corpo da resposta", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
      ndjsonResponse([{ error: "boom" }], 500),
    );
    await expect(callPageForge({ productName: "X" })).rejects.toThrow(/PageForge respondeu 500/);
  });

  it("lança PageForgeError quando a conexão falha (rede fora do ar)", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("fetch failed"));
    await expect(callPageForge({ productName: "X" })).rejects.toThrow(PageForgeError);
  });

  it("lança PageForgeError se a resposta não tiver html (nunca devolve string vazia como sucesso)", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
      ndjsonResponse([{ t: "done", ok: true, html: "" }]),
    );
    await expect(callPageForge({ productName: "X" })).rejects.toThrow(/não retornou HTML válido/);
  });
});
