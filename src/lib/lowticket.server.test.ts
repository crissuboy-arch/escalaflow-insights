import { describe, it, expect, vi, beforeEach } from "vitest";

const gatewayMock = vi.fn();
vi.mock("@/lib/aiService", () => ({
  callGateway: (...args: unknown[]) => gatewayMock(...args),
  safeJSON: (raw: unknown) => JSON.parse(raw as string),
}));

import {
  LowTicketItemSchema,
  LowTicketOfferSchema,
  aiGenerateLowTicketOffer,
  aiRegenerateLowTicketItem,
} from "./lowticket.server";

const ITEM = { titulo: "Bônus X", preco: "R$ 19", descricao: "Resolve Y", gatilhoPsicologico: "escassez" };

function offerPayload() {
  return {
    principal: {
      titulo: "Curso Principal",
      preco: "R$ 47",
      descricao: "Descrição completa do produto principal",
      gatilhoPsicologico: "âncora de preço",
      promessa: "Resultado em 7 dias",
      stack: ["módulo 1", "módulo 2", "módulo 3"],
      garantia: "7 dias",
      precoAncora: "R$ 197",
      urgencia: "turma fecha hoje",
      cta: "Quero começar agora",
    },
    orderBumps: [ITEM, ITEM, ITEM],
    bonus: [ITEM, ITEM, ITEM, ITEM],
  };
}

function mockGatewayResponse(payload: unknown) {
  gatewayMock.mockResolvedValueOnce({
    choices: [{ message: { content: JSON.stringify(payload) } }],
  });
}

beforeEach(() => {
  gatewayMock.mockReset();
});

describe("LowTicketOfferSchema", () => {
  it("exige exatamente 3 order bumps e 4 bônus", () => {
    expect(() => LowTicketOfferSchema.parse(offerPayload())).not.toThrow();

    const comPoucosBumps = { ...offerPayload(), orderBumps: [ITEM] };
    expect(() => LowTicketOfferSchema.parse(comPoucosBumps)).toThrow();

    const comPoucosBonus = { ...offerPayload(), bonus: [ITEM] };
    expect(() => LowTicketOfferSchema.parse(comPoucosBonus)).toThrow();
  });
});

describe("aiGenerateLowTicketOffer", () => {
  it("parseia a resposta do gateway na forma 1 principal + 3 bumps + 4 bônus", async () => {
    mockGatewayResponse(offerPayload());

    const result = await aiGenerateLowTicketOffer({ productName: "Curso de Yoga" });

    expect(result.principal.titulo).toBe("Curso Principal");
    expect(result.orderBumps).toHaveLength(3);
    expect(result.bonus).toHaveLength(4);
  });

  it("inclui o contexto (dores/desejos/objeções) no prompt enviado ao gateway", async () => {
    mockGatewayResponse(offerPayload());

    await aiGenerateLowTicketOffer({
      productName: "Curso de Yoga",
      dores: ["dor nas costas"],
      desejos: ["flexibilidade"],
      objecoesNaoRespondidas: ["preço alto"],
    });

    const [[call]] = gatewayMock.mock.calls;
    const userMessage = (call as { messages: Array<{ content: string }> }).messages[1].content;
    expect(userMessage).toContain("dor nas costas");
    expect(userMessage).toContain("flexibilidade");
    expect(userMessage).toContain("preço alto");
  });

  it("propaga um JSON malformado do gateway como erro de validação", async () => {
    gatewayMock.mockResolvedValueOnce({ choices: [{ message: { content: "{not json" } }] });
    await expect(aiGenerateLowTicketOffer({ productName: "Curso de Yoga" })).rejects.toThrow();
  });
});

describe("aiRegenerateLowTicketItem", () => {
  it("retorna um único item validado pelo LowTicketItemSchema", async () => {
    mockGatewayResponse(ITEM);

    const result = await aiRegenerateLowTicketItem(
      { productName: "Curso de Yoga" },
      "bonus",
      { titulo: "Bônus antigo", preco: "R$ 9", descricao: "velho" },
      [{ titulo: "Outro bônus" }],
      "foque em dor lombar",
    );

    expect(() => LowTicketItemSchema.parse(result)).not.toThrow();
    expect(result.titulo).toBe("Bônus X");
  });

  it("inclui a instrução do usuário e os títulos dos itens irmãos no prompt", async () => {
    mockGatewayResponse(ITEM);

    await aiRegenerateLowTicketItem(
      { productName: "Curso de Yoga" },
      "order_bump",
      { titulo: "Bump antigo", preco: "R$ 9", descricao: "velho" },
      [{ titulo: "Bônus irmão 1" }, { titulo: "Bônus irmão 2" }],
      "mais barato",
    );

    const [[call]] = gatewayMock.mock.calls;
    const userMessage = (call as { messages: Array<{ content: string }> }).messages[1].content;
    expect(userMessage).toContain("mais barato");
    expect(userMessage).toContain("Bônus irmão 1");
    expect(userMessage).toContain("Bônus irmão 2");
  });
});
