import { z } from "zod";
import { AGENT_ALEX_HORMOZI, withAgent } from "./agents";
import { callGateway, safeJSON } from "@/lib/aiService";

const aiChat = callGateway;

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const LowTicketItemSchema = z.object({
  titulo: z.string(),
  preco: z.string(),
  descricao: z.string(),
  gatilhoPsicologico: z.string().default(""),
});
export type LowTicketItem = z.infer<typeof LowTicketItemSchema>;

export const LowTicketPrincipalSchema = LowTicketItemSchema.extend({
  promessa: z.string(),
  stack: z.array(z.string()).min(3),
  garantia: z.string(),
  precoAncora: z.string(),
  urgencia: z.string(),
  cta: z.string(),
});
export type LowTicketPrincipal = z.infer<typeof LowTicketPrincipalSchema>;

// Exatamente 1 produto principal + 3 order bumps + 4 bônus — a forma que o
// construtor de ofertas low ticket exige (não a forma livre de CheckoutOfferSchema).
export const LowTicketOfferSchema = z.object({
  principal: LowTicketPrincipalSchema,
  orderBumps: z.array(LowTicketItemSchema).length(3),
  bonus: z.array(LowTicketItemSchema).length(4),
});
export type LowTicketOffer = z.infer<typeof LowTicketOfferSchema>;

export type LowTicketContext = {
  productName: string;
  niche?: string;
  audience?: string;
  promise?: string;
  price?: string;
  dores?: string[];
  desejos?: string[];
  beneficios?: string[];
  objecoesNaoRespondidas?: string[];
};

export type LowTicketItemType = "principal" | "order_bump" | "bonus";

// ─── Prompt base ──────────────────────────────────────────────────────────────

const SYSTEM = withAgent(
  AGENT_ALEX_HORMOZI,
  `Você é o arquiteto de ofertas low ticket mais preciso do mercado digital brasileiro,
combinando Alex Hormozi (Value Equation, stack de valor) e Russell Brunson
(value stacking, bônus-surpresa).

REGRAS ABSOLUTAS (formato fixo, sem exceção):
1. Exatamente 1 produto PRINCIPAL, exatamente 3 ORDER BUMPS, exatamente 4 BÔNUS — nunca mais, nunca menos.
2. Cada order bump é uma solução COMPLEMENTAR de baixo preço (R$ 9-47), nunca compete com o principal.
3. Cada bônus resolve uma objeção específica ou amplia um desejo específico — nunca genérico.
4. O stack de valor do principal deve somar 10x-20x o preço pedido.
5. Sempre JSON válido, sem markdown, sem texto fora do JSON.`,
);

function contextBlock(ctx: LowTicketContext): string {
  const lines = [
    `PRODUTO: ${ctx.productName}`,
    `NICHO: ${ctx.niche || "—"}`,
    `PÚBLICO: ${ctx.audience || "—"}`,
    `PROMESSA: ${ctx.promise || "—"}`,
    `PREÇO ALVO: ${ctx.price || "—"}`,
  ];
  if (ctx.dores?.length) lines.push(`DORES DETECTADAS: ${ctx.dores.join("; ")}`);
  if (ctx.desejos?.length) lines.push(`DESEJOS DETECTADOS: ${ctx.desejos.join("; ")}`);
  if (ctx.beneficios?.length) lines.push(`BENEFÍCIOS JÁ COMUNICADOS: ${ctx.beneficios.join("; ")}`);
  if (ctx.objecoesNaoRespondidas?.length) {
    lines.push(`OBJEÇÕES NÃO RESPONDIDAS (priorize os bônus para estas): ${ctx.objecoesNaoRespondidas.join("; ")}`);
  }
  return lines.join("\n");
}

const ITEM_SHAPE = `{ "titulo": "...", "preco": "R$ ...", "descricao": "1-2 frases", "gatilhoPsicologico": "..." }`;

// ─── Geração completa (Módulo 2) ──────────────────────────────────────────────

export async function aiGenerateLowTicketOffer(ctx: LowTicketContext): Promise<LowTicketOffer> {
  const prompt = `Arquitete a oferta low ticket COMPLETA para o produto abaixo.

${contextBlock(ctx)}

Devolva EXATAMENTE este JSON (1 principal + 3 orderBumps + 4 bonus, sem variar a contagem):
{
  "principal": {
    "titulo": "nome do produto principal",
    "preco": "R$ ...",
    "precoAncora": "R$ ... (preço riscado, maior)",
    "descricao": "descrição completa (3-5 frases): resultado específico e para quem é",
    "promessa": "promessa central em 1 frase",
    "stack": ["item do stack com valor percebido", "..."],
    "garantia": "garantia que transfere risco total",
    "urgencia": "razão real de urgência (não genérica)",
    "cta": "texto do botão (até 40 chars)",
    "gatilhoPsicologico": "âncora de preço / escassez / prova social — o que mais pesa na decisão"
  },
  "orderBumps": [${ITEM_SHAPE}, ${ITEM_SHAPE}, ${ITEM_SHAPE}],
  "bonus": [${ITEM_SHAPE}, ${ITEM_SHAPE}, ${ITEM_SHAPE}, ${ITEM_SHAPE}]
}`;

  const res = (await aiChat({
    model: "google/gemini-3-flash-preview",
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: prompt },
    ],
    response_format: { type: "json_object" },
  })) as { choices?: Array<{ message?: { content?: string } }> };
  const content = res.choices?.[0]?.message?.content ?? "{}";
  return LowTicketOfferSchema.parse(safeJSON(content));
}

// ─── Regeneração parcial (1 item só) ──────────────────────────────────────────

export async function aiRegenerateLowTicketItem(
  ctx: LowTicketContext,
  tipo: LowTicketItemType,
  itemAtual: { titulo: string; preco: string; descricao: string },
  irmaos: Array<{ titulo: string }>,
  instrucao?: string,
): Promise<LowTicketItem> {
  const tipoLabel =
    tipo === "principal" ? "produto PRINCIPAL" : tipo === "order_bump" ? "ORDER BUMP" : "BÔNUS";
  const prompt = `Gere UMA NOVA VERSÃO de um único ${tipoLabel} desta oferta low ticket — não repita os outros itens já existentes.

${contextBlock(ctx)}

ITEM ATUAL (substituir): ${itemAtual.titulo} — ${itemAtual.preco} — ${itemAtual.descricao}
OUTROS ITENS JÁ EXISTENTES NA OFERTA (não duplicar o tema): ${irmaos.map((i) => i.titulo).join("; ") || "—"}
${instrucao ? `INSTRUÇÃO DO USUÁRIO: ${instrucao}` : ""}

Devolva EXATAMENTE este JSON: ${ITEM_SHAPE}`;

  const res = (await aiChat({
    model: "google/gemini-3-flash-preview",
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: prompt },
    ],
    response_format: { type: "json_object" },
  })) as { choices?: Array<{ message?: { content?: string } }> };
  const content = res.choices?.[0]?.message?.content ?? "{}";
  return LowTicketItemSchema.parse(safeJSON(content));
}
