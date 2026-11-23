import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderPinkLogicCarouselSlide, isPinkLogicConfigured, PinkLogicError } from "./pinklogic.server";

const VALID_KEY = "a".repeat(32);

describe("isPinkLogicConfigured", () => {
  const original = process.env.PINK_LOGIC_SERVICE_KEY;
  afterEach(() => {
    process.env.PINK_LOGIC_SERVICE_KEY = original;
  });

  it("false quando a chave está ausente ou curta", () => {
    delete process.env.PINK_LOGIC_SERVICE_KEY;
    expect(isPinkLogicConfigured()).toBe(false);
    process.env.PINK_LOGIC_SERVICE_KEY = "curta-demais";
    expect(isPinkLogicConfigured()).toBe(false);
  });

  it("true quando a chave tem >= 32 caracteres", () => {
    process.env.PINK_LOGIC_SERVICE_KEY = VALID_KEY;
    expect(isPinkLogicConfigured()).toBe(true);
  });
});

describe("renderPinkLogicCarouselSlide", () => {
  const originalFetch = global.fetch;
  const originalKey = process.env.PINK_LOGIC_SERVICE_KEY;

  beforeEach(() => {
    global.fetch = vi.fn();
    process.env.PINK_LOGIC_SERVICE_KEY = VALID_KEY;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env.PINK_LOGIC_SERVICE_KEY = originalKey;
  });

  it("nunca chama a rede sem PINK_LOGIC_SERVICE_KEY configurada (fail-closed)", async () => {
    delete process.env.PINK_LOGIC_SERVICE_KEY;
    await expect(renderPinkLogicCarouselSlide({ title: "X" })).rejects.toThrow(PinkLogicError);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("envia Authorization: Bearer <service key> e devolve a imagem real como data URL", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      arrayBuffer: () => Promise.resolve(bytes.buffer),
    } as Response);
    const r = await renderPinkLogicCarouselSlide({ title: "Minha Oferta" });
    expect(r.imageDataUrl.startsWith("data:image/png;base64,")).toBe(true);
    const [url, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(url)).toMatch(/\/api\/carousel\/render$/);
    expect(init.headers.authorization).toBe(`Bearer ${VALID_KEY}`);
    expect(JSON.parse(init.body as string).title).toBe("Minha Oferta");
  });

  it("lança PinkLogicError real com o corpo de erro em HTTP não-2xx — nunca finge sucesso", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ error: "Sessão inválida ou expirada" }),
    } as Response);
    await expect(renderPinkLogicCarouselSlide({ title: "X" })).rejects.toThrow(
      /Pink Logic respondeu 401.*Sessão inválida/,
    );
  });

  it("lança PinkLogicError se a resposta vier vazia", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
    } as Response);
    await expect(renderPinkLogicCarouselSlide({ title: "X" })).rejects.toThrow(/nenhuma imagem/);
  });

  it("lança PinkLogicError quando a conexão falha", async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("network down"));
    await expect(renderPinkLogicCarouselSlide({ title: "X" })).rejects.toThrow(PinkLogicError);
  });
});
