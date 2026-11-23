import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Source-text assertions — same convention as ModelarProdutoDialog.test.ts.
const SALES_PAGE_TAB_SRC = readFileSync(join(__dirname, "SalesPageTab.tsx"), "utf-8");
const CREATIVES_TAB_SRC = readFileSync(join(__dirname, "CreativesTab.tsx"), "utf-8");
const PAGEFORGE_FN_SRC = readFileSync(
  join(__dirname, "../../../lib/pageforge.functions.ts"),
  "utf-8",
);
const PINKLOGIC_FN_SRC = readFileSync(
  join(__dirname, "../../../lib/pinklogic.functions.ts"),
  "utf-8",
);
const PROJETOS_ID_SRC = readFileSync(
  join(__dirname, "../../../routes/_authenticated/projetos.$id.tsx"),
  "utf-8",
);

describe("SalesPageTab — PageForge é uma chamada real adicional, não substitui o gerador existente", () => {
  it("mantém o gerador interno existente (generateSalesPage) intacto", () => {
    expect(SALES_PAGE_TAB_SRC).toMatch(/generateSalesPage/);
  });

  it("adiciona generateSalesPageViaPageForge e exibe o HTML real retornado (iframe + download)", () => {
    expect(SALES_PAGE_TAB_SRC).toMatch(/generateSalesPageViaPageForge/);
    expect(SALES_PAGE_TAB_SRC).toMatch(/srcDoc=\{pageForgeHtml\}/);
    expect(SALES_PAGE_TAB_SRC).toMatch(/downloadPageForgeHtml/);
  });
});

describe("CreativesTab — Pink Logic é uma chamada real adicional, não substitui o gerador existente", () => {
  it("mantém o gerador interno existente (generateCreative) intacto", () => {
    expect(CREATIVES_TAB_SRC).toMatch(/generateCreative\b/);
  });

  it("adiciona generateCreativeViaPinkLogic e exibe a imagem real retornada (PNG + download)", () => {
    expect(CREATIVES_TAB_SRC).toMatch(/generateCreativeViaPinkLogic/);
    expect(CREATIVES_TAB_SRC).toMatch(/src=\{c\.imageDataUrl\}/);
    expect(CREATIVES_TAB_SRC).toMatch(/download=\{`criativo-pinklogic-\$\{i\}\.png`\}/);
  });
});

describe("pageforge.functions.ts — nunca finge sucesso quando o PageForge falha", () => {
  it("relança a mensagem real de PageForgeError, nunca um texto genérico silencioso", () => {
    expect(PAGEFORGE_FN_SRC).toMatch(/instanceof PageForgeError \? e\.message/);
  });

  it("persiste o html real em meta.salesPageForge, não em um campo que o viewer já usa para outra coisa", () => {
    expect(PAGEFORGE_FN_SRC).toMatch(/salesPageForge: \{ html, generatedAt/);
  });
});

describe("pinklogic.functions.ts — nunca finge sucesso quando o Pink Logic falha", () => {
  it("relança a mensagem real de PinkLogicError, nunca um texto genérico silencioso", () => {
    expect(PINKLOGIC_FN_SRC).toMatch(/instanceof PinkLogicError \? e\.message/);
  });

  it("acumula (não substitui) os criativos anteriores em meta.creativesPinkLogic", () => {
    expect(PINKLOGIC_FN_SRC).toMatch(/\[\.\.\.existingList, entry\]/);
  });
});

describe("projetos.$id.tsx — os dois conectores reais estão ligados na página do projeto", () => {
  it("passa initialPageForgeHtml/onSavedPageForge para a aba Página", () => {
    expect(PROJETOS_ID_SRC).toMatch(/initialPageForgeHtml=/);
    expect(PROJETOS_ID_SRC).toMatch(/onSavedPageForge=/);
  });

  it("passa initialPinkLogic/onSavedPinkLogic para a aba Criativos", () => {
    expect(PROJETOS_ID_SRC).toMatch(/initialPinkLogic=/);
    expect(PROJETOS_ID_SRC).toMatch(/onSavedPinkLogic=/);
  });
});
