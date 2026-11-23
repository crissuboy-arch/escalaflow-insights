import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Source-text assertions only (no module import / render) — this codebase's
// vitest config runs in a plain "node" environment without a DOM or
// testing-library, matching the convention in TransformToProjectButton.test.ts.
const DIALOG_SRC = readFileSync(join(__dirname, "ModelarProdutoDialog.tsx"), "utf-8");
const PROJECT_FUNCTIONS_SRC = readFileSync(
  join(__dirname, "../lib/project.functions.ts"),
  "utf-8",
);
const OFERTAS_SALVAS_SRC = readFileSync(
  join(__dirname, "../routes/_authenticated/ofertas-salvas.tsx"),
  "utf-8",
);
const OFERTAS_ESCALADAS_SRC = readFileSync(
  join(__dirname, "../routes/_authenticated/ofertas-escaladas.tsx"),
  "utf-8",
);
const MINERAR_AVANCADO_SRC = readFileSync(
  join(__dirname, "../routes/_authenticated/minerar-avancado.tsx"),
  "utf-8",
);
const GENERATE_OFFER_MODAL_SRC = readFileSync(
  join(__dirname, "minerar/GenerateOfferModal.tsx"),
  "utf-8",
);
const EBOOK_VIEWER_SRC = readFileSync(
  join(__dirname, "../routes/_authenticated/produtos.ebook.$id.tsx"),
  "utf-8",
);
const PROJETOS_ID_SRC = readFileSync(
  join(__dirname, "../routes/_authenticated/projetos.$id.tsx"),
  "utf-8",
);

describe("PRODUCT_FORMATS — contrato dos 5 formatos pedidos (eBook/Curso/Desafio/Protocolo/Aplicativo)", () => {
  it("expõe exatamente os 5 formatos, nesta ordem", () => {
    const order = [...DIALOG_SRC.matchAll(/value:\s*"(ebook|curso|desafio|protocolo|aplicativo)"/g)].map(
      (m) => m[1],
    );
    expect(order).toEqual(["ebook", "curso", "desafio", "protocolo", "aplicativo"]);
  });

  it("só o bloco 'aplicativo' é marcado manual: true", () => {
    const blocks = DIALOG_SRC.split(/\{\s*\n\s*value:/).slice(1);
    for (const block of blocks) {
      const isAplicativo = /^\s*"aplicativo"/.test(block);
      if (isAplicativo) expect(block).toMatch(/manual:\s*true/);
      else expect(block.split("},")[0]).not.toMatch(/manual:\s*true/);
    }
  });

  it("a descrição de 'aplicativo' nunca promete geração automática (Craft Anything é local)", () => {
    expect(DIALOG_SRC).toMatch(/Requer execução local \(CLI\)/);
  });
});

describe("Wiring real: Modelar Produto pede o formato antes de criar o projeto", () => {
  it("ModelarProdutoDialog nunca chama createProjectFromOffer diretamente — só devolve o formato escolhido via onConfirm", () => {
    expect(DIALOG_SRC).not.toMatch(/createProjectFromOffer/);
    expect(DIALOG_SRC).toMatch(/onConfirm\(format\)/);
  });

  it("ofertas-salvas.tsx abre o picker de formato (setFormatTarget) em vez de criar o projeto direto no clique", () => {
    expect(OFERTAS_SALVAS_SRC).toMatch(/import \{ ModelarProdutoDialog, type ProductFormat \}/);
    expect(OFERTAS_SALVAS_SRC).toMatch(/onClick=\{\(\) => setFormatTarget\(a\)\}/);
    expect(OFERTAS_SALVAS_SRC).toMatch(/<ModelarProdutoDialog/);
    // Label preservada — nenhuma renomeação de texto visível ao usuário.
    expect(OFERTAS_SALVAS_SRC).toMatch(/"Modelar Estratégia"/);
  });

  it("ofertas-escaladas.tsx abre o picker de formato em vez de chamar onModel direto no clique", () => {
    expect(OFERTAS_ESCALADAS_SRC).toMatch(/onClick=\{\(\) => setFormatTarget\(r\)\}/);
    expect(OFERTAS_ESCALADAS_SRC).toMatch(/<ModelarProdutoDialog/);
    expect(OFERTAS_ESCALADAS_SRC).toMatch(/title="Modelar Estratégia"/);
  });

  it("minerar-avancado.tsx abre o picker de formato em vez do handler inline antigo", () => {
    expect(MINERAR_AVANCADO_SRC).toMatch(/onClick=\{\(\) => setFormatTarget\(a\)\}/);
    expect(MINERAR_AVANCADO_SRC).toMatch(/<ModelarProdutoDialog/);
    expect(MINERAR_AVANCADO_SRC).toMatch(/"Modelar Estratégia"/);
  });
});

describe("project.functions.ts — format é aditivo, nunca muda o mode existente", () => {
  it("FromOfferSchema aceita format com default 'ebook'", () => {
    expect(PROJECT_FUNCTIONS_SRC).toMatch(/format: ProductFormatSchema\.default\("ebook"\)/);
  });

  it("createProjectFromOffer continua gravando mode: \"combo\" (nenhuma aba deixa de existir por causa do formato)", () => {
    const handlerBlock = PROJECT_FUNCTIONS_SRC.split("export const createProjectFromOffer")[1];
    expect(handlerBlock).toMatch(/mode: "combo"/);
  });

  it("o meta gravado inclui buildFormatMeta(data.format) em vez de reimplementar o mapeamento inline", () => {
    expect(PROJECT_FUNCTIONS_SRC).toMatch(/\.\.\.buildFormatMeta\(data\.format\)/);
  });
});

describe("Formato eBook — geração completa real, não um botão demonstrativo", () => {
  const sites = [
    { name: "ofertas-salvas.tsx", src: OFERTAS_SALVAS_SRC },
    { name: "ofertas-escaladas.tsx", src: OFERTAS_ESCALADAS_SRC },
    { name: "minerar-avancado.tsx", src: MINERAR_AVANCADO_SRC },
    { name: "GenerateOfferModal.tsx", src: GENERATE_OFFER_MODAL_SRC },
  ];

  it.each(sites)(
    "$name: ao escolher formato eBook, chama generateProjectEbook (não só cria o projeto)",
    ({ src }) => {
      expect(src).toMatch(/import \{[^}]*generateProjectEbook[^}]*\} from "@\/lib\/project\.functions"/);
      expect(src).toMatch(/format === "ebook"/);
      expect(src).toMatch(/genEbook\(\{\s*data:\s*\{[^}]*mode:\s*"kdp"/s);
    },
  );

  it.each(sites)(
    "$name: navega para o visualizador real /produtos/ebook/$id (não para o hub genérico do projeto)",
    ({ src }) => {
      expect(src).toMatch(/to:\s*"\/produtos\/ebook\/\$id"/);
    },
  );

  it("produtos.ebook.$id.tsx carrega o rascunho real (loadEbookDraft) — não é um picker de template genérico", () => {
    expect(EBOOK_VIEWER_SRC).toMatch(/loadEbookDraft/);
    expect(EBOOK_VIEWER_SRC).not.toMatch(/PremiumTemplates/);
  });

  it("produtos.ebook.$id.tsx exporta PDF com o gerador real (generateEbookPDF), nunca finge sucesso sem capítulos", () => {
    expect(EBOOK_VIEWER_SRC).toMatch(/generateEbookPDF\(/);
    expect(EBOOK_VIEWER_SRC).toMatch(/disabled=\{exporting \|\| chapters\.length === 0\}/);
  });

  it("projetos.$id.tsx: os links de Ebook/Exportar apontam para o visualizador real por id, não para o seletor de templates por search param", () => {
    expect(PROJETOS_ID_SRC).toMatch(/to="\/produtos\/ebook\/\$id" params=\{\{ id: project\.ebook_id \}\}/);
    expect(PROJETOS_ID_SRC).not.toMatch(/to="\/produtos\/ebook" search=\{\{ id: project\.ebook_id \}/);
    // Não promete DOCX/EPUB, que não têm exportador real ligado a este fluxo.
    expect(PROJETOS_ID_SRC).not.toMatch(/PDF, DOCX, EPUB/);
  });
});
