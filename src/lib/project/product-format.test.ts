import { describe, it, expect } from "vitest";
import { buildFormatMeta, PRODUCT_FORMAT_LABEL, type ProductFormat } from "./product-format";

const FORMATS: ProductFormat[] = ["ebook", "curso", "desafio", "protocolo", "aplicativo"];

describe("buildFormatMeta", () => {
  it("sempre inclui format e formatLabel para os 5 formatos suportados", () => {
    for (const format of FORMATS) {
      const meta = buildFormatMeta(format);
      expect(meta.format).toBe(format);
      expect(meta.formatLabel).toBe(PRODUCT_FORMAT_LABEL[format]);
    }
  });

  it("nunca inclui appBuild para formatos automáticos (ebook/curso/desafio/protocolo)", () => {
    for (const format of ["ebook", "curso", "desafio", "protocolo"] as ProductFormat[]) {
      expect(buildFormatMeta(format).appBuild).toBeUndefined();
    }
  });

  it("'aplicativo' declara status manual e a ferramenta real (craft-anything), nunca geração automática", () => {
    const meta = buildFormatMeta("aplicativo");
    const appBuild = meta.appBuild as Record<string, unknown>;
    expect(appBuild).toBeDefined();
    expect(appBuild.status).toBe("requires_local_tool");
    expect(appBuild.tool).toBe("craft-anything");
    // The note must say generation is NOT automatic (local execution required),
    // never claim it happens automatically.
    expect(String(appBuild.note)).toMatch(/não é automátic/i);
  });
});
