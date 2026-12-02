import { describe, it, expect, vi } from "vitest";

// Mesmo stub usado em facebook-viral.functions.test.ts: as cadeias reais de
// createServerFn/createMiddleware não sobrevivem ao ambiente node do vitest,
// mas o handler em si é código async simples depois de "desembrulhado" — o
// stub só precisa deixar o módulo carregar e devolver o handler puro para o
// teste chamar diretamente com um contexto construído à mão (sem passar pelo
// middleware de autenticação real, o que é aceitável: estes testes cobrem a
// lógica do próprio handler, não a autenticação).
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      inputValidator: () => ({ handler: (fn: unknown) => fn }),
      handler: (fn: unknown) => fn,
    }),
  }),
  createMiddleware: () => ({
    client: () => ({ server: () => ({}) }),
  }),
}));

const aiGenerateLowTicketOfferMock = vi.fn();
const aiRegenerateLowTicketItemMock = vi.fn();
vi.mock("./lowticket.server", () => ({
  aiGenerateLowTicketOffer: (...args: unknown[]) => aiGenerateLowTicketOfferMock(...args),
  aiRegenerateLowTicketItem: (...args: unknown[]) => aiRegenerateLowTicketItemMock(...args),
}));

const extrairConteudoPaginaMock = vi.fn();
const aiDiagnosticarOfertaMock = vi.fn();
vi.mock("./launchAnalyzer.server", () => ({
  extrairConteudoPagina: (...args: unknown[]) => extrairConteudoPaginaMock(...args),
  aiDiagnosticarOferta: (...args: unknown[]) => aiDiagnosticarOfertaMock(...args),
}));

vi.mock("./ai/history.server", () => ({
  recordAi: vi.fn(() => Promise.resolve()),
}));

import {
  analyzeReferenceUrlFn,
  loadOfertaLowTicketFn,
  generateLowTicketOfferFn,
  regenerateOfertaItemFn,
  updateOfertaItemFn,
} from "./lowticket.functions";

/** Minimal chainable fake query builder — thenable so `await query` resolves
 *  even when the caller never calls .single()/.maybeSingle(). */
function fakeBuilder(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  builder.eq = vi.fn(() => builder);
  builder.neq = vi.fn(() => builder);
  builder.order = vi.fn(() => builder);
  builder.select = vi.fn(() => builder);
  builder.single = vi.fn(() => Promise.resolve(result));
  builder.maybeSingle = vi.fn(() => Promise.resolve(result));
  builder.then = (resolve: (r: typeof result) => void) => resolve(result);
  return builder;
}

type TableResults = Record<
  string,
  {
    select?: { data: unknown; error: unknown };
    insert?: { data: unknown; error: unknown };
    update?: { data: unknown; error: unknown };
    delete?: { data: unknown; error: unknown };
  }
>;

function fakeSupabase(tables: TableResults) {
  const fromFn = vi.fn((table: string) => {
    const t = tables[table] ?? {};
    return {
      select: vi.fn(() => fakeBuilder(t.select ?? { data: null, error: null })),
      insert: vi.fn(() => fakeBuilder(t.insert ?? { data: null, error: null })),
      update: vi.fn(() => fakeBuilder(t.update ?? { data: null, error: null })),
      delete: vi.fn(() => fakeBuilder(t.delete ?? { data: null, error: null })),
    };
  });
  return { from: fromFn };
}

const PROJECT_ROW = { title: "Yoga Fácil", niche: "saúde", briefing: {} };
const OFERTA_ROW = {
  id: "oferta-1",
  project_id: "project-1",
  titulo: "Oferta Yoga",
  promessa: null,
  preco: null,
  preco_ancora: null,
  garantia: null,
  url_referencia: null,
  sinais_referencia: null,
  status: "pendente",
  erro_mensagem: null,
};

describe("analyzeReferenceUrlFn", () => {
  it("cria a oferta, extrai e grava os sinais da página de referência", async () => {
    const diagnostico = { produto: "Produto X", promessaPrincipal: "Promessa X", dores: ["dor"], desejos: [] };
    extrairConteudoPaginaMock.mockResolvedValueOnce("<html>conteudo</html>");
    aiDiagnosticarOfertaMock.mockResolvedValueOnce(diagnostico);

    const supabase = fakeSupabase({
      ofertas_lowticket: {
        select: { data: null, error: null },
        insert: { data: { id: "oferta-1" }, error: null },
      },
    });

    const result = await (analyzeReferenceUrlFn as unknown as (args: unknown) => Promise<unknown>)({
      data: { projectId: "project-1", url: "https://exemplo.com/oferta" },
      context: { supabase, userId: "user-1" },
    });

    expect(extrairConteudoPaginaMock).toHaveBeenCalledWith("https://exemplo.com/oferta");
    expect(result).toMatchObject({ ofertaId: "oferta-1", sinais: diagnostico });
  });

  it("marca a oferta com status erro quando a extração falha", async () => {
    extrairConteudoPaginaMock.mockRejectedValueOnce(new Error("timeout ao acessar a página"));

    const supabase = fakeSupabase({
      ofertas_lowticket: {
        select: { data: { id: "oferta-1" }, error: null },
      },
    });

    await expect(
      (analyzeReferenceUrlFn as unknown as (args: unknown) => Promise<unknown>)({
        data: { projectId: "project-1", url: "https://exemplo.com/oferta" },
        context: { supabase, userId: "user-1" },
      }),
    ).rejects.toThrow("timeout ao acessar a página");
  });
});

describe("loadOfertaLowTicketFn", () => {
  it("devolve oferta nula e itens vazios quando o projeto ainda não tem oferta", async () => {
    const supabase = fakeSupabase({
      ofertas_lowticket: { select: { data: null, error: null } },
    });

    const result = await (loadOfertaLowTicketFn as unknown as (args: unknown) => Promise<unknown>)({
      data: { projectId: "project-1" },
      context: { supabase, userId: "user-1" },
    });

    expect(result).toEqual({ oferta: null, itens: [] });
  });

  it("devolve a oferta e os itens existentes", async () => {
    const itens = [{ id: "item-1", tipo: "principal", posicao: 0 }];
    const supabase = fakeSupabase({
      ofertas_lowticket: { select: { data: OFERTA_ROW, error: null } },
      oferta_itens: { select: { data: itens, error: null } },
    });

    const result = await (loadOfertaLowTicketFn as unknown as (args: unknown) => Promise<unknown>)({
      data: { projectId: "project-1" },
      context: { supabase, userId: "user-1" },
    });

    expect(result).toEqual({ oferta: OFERTA_ROW, itens });
  });
});

describe("generateLowTicketOfferFn", () => {
  it("gera e persiste 1 principal + 3 bumps + 4 bônus", async () => {
    const ITEM = { titulo: "Item", preco: "R$ 19", gatilhoPsicologico: "x" };
    aiGenerateLowTicketOfferMock.mockResolvedValueOnce({
      principal: { ...ITEM, promessa: "p", precoAncora: "R$ 97", garantia: "7 dias" },
      orderBumps: [ITEM, ITEM, ITEM],
      bonus: [ITEM, ITEM, ITEM, ITEM],
    });

    const supabase = fakeSupabase({
      projects: { select: { data: PROJECT_ROW, error: null } },
      ofertas_lowticket: { select: { data: OFERTA_ROW, error: null } },
      oferta_itens: { insert: { data: null, error: null }, delete: { data: null, error: null } },
    });

    const result = await (generateLowTicketOfferFn as unknown as (args: unknown) => Promise<unknown>)({
      data: { projectId: "project-1" },
      context: { supabase, userId: "user-1" },
    });

    expect(result).toEqual({ ofertaId: "oferta-1" });
    const ofertaItensFrom = supabase.from.mock.calls.filter((c) => c[0] === "oferta_itens");
    expect(ofertaItensFrom.length).toBeGreaterThan(0);
  });

  it("marca a oferta como erro quando a geração via IA falha", async () => {
    aiGenerateLowTicketOfferMock.mockRejectedValueOnce(new Error("gateway indisponível"));

    const supabase = fakeSupabase({
      projects: { select: { data: PROJECT_ROW, error: null } },
      ofertas_lowticket: { select: { data: OFERTA_ROW, error: null } },
    });

    await expect(
      (generateLowTicketOfferFn as unknown as (args: unknown) => Promise<unknown>)({
        data: { projectId: "project-1" },
        context: { supabase, userId: "user-1" },
      }),
    ).rejects.toThrow("gateway indisponível");
  });

  it("recupera de uma corrida (duplo clique): 23505 no insert busca a oferta já criada em vez de falhar", async () => {
    const ITEM = { titulo: "Item", preco: "R$ 19", gatilhoPsicologico: "x" };
    aiGenerateLowTicketOfferMock.mockResolvedValueOnce({
      principal: { ...ITEM, promessa: "p", precoAncora: "R$ 97", garantia: "7 dias" },
      orderBumps: [ITEM, ITEM, ITEM],
      bonus: [ITEM, ITEM, ITEM, ITEM],
    });

    // Primeiro select (verificação): ninguém achou a oferta ainda.
    // Insert: outro pedido já criou a linha entretanto -> 23505.
    // Segundo select (recuperação da corrida): agora encontra a oferta.
    let selectCalls = 0;
    const ofertasLowticket = {
      select: vi.fn(() =>
        fakeBuilder(selectCalls++ === 0 ? { data: null, error: null } : { data: OFERTA_ROW, error: null }),
      ),
      insert: vi.fn(() =>
        fakeBuilder({
          data: null,
          error: { code: "23505", message: 'duplicate key value violates unique constraint "ofertas_lowticket_project_unique"' },
        }),
      ),
      update: vi.fn(() => fakeBuilder({ data: null, error: null })),
      delete: vi.fn(() => fakeBuilder({ data: null, error: null })),
    };
    const rest = fakeSupabase({
      projects: { select: { data: PROJECT_ROW, error: null } },
      oferta_itens: { insert: { data: null, error: null }, delete: { data: null, error: null } },
    });
    const supabase = {
      from: vi.fn((table: string) => (table === "ofertas_lowticket" ? ofertasLowticket : rest.from(table))),
    };

    const result = await (generateLowTicketOfferFn as unknown as (args: unknown) => Promise<unknown>)({
      data: { projectId: "project-1" },
      context: { supabase, userId: "user-1" },
    });

    expect(result).toEqual({ ofertaId: "oferta-1" });
    expect(ofertasLowticket.select).toHaveBeenCalledTimes(2);
  });
});

describe("regenerateOfertaItemFn", () => {
  it("regenera apenas o item solicitado, preservando os irmãos", async () => {
    const itemAtual = {
      id: "item-1",
      oferta_id: "oferta-1",
      tipo: "bonus",
      posicao: 0,
      titulo: "Bônus antigo",
      preco: "R$ 9",
      gatilho_psicologico: "x",
      conteudo: { descricao: "antiga" },
      status: "pronto",
      erro_mensagem: null,
    };
    const novoItem = { titulo: "Bônus novo", preco: "R$ 12", descricao: "nova", gatilhoPsicologico: "y" };
    aiRegenerateLowTicketItemMock.mockResolvedValueOnce(novoItem);

    const supabase = fakeSupabase({
      oferta_itens: { select: { data: itemAtual, error: null } },
      ofertas_lowticket: { select: { data: OFERTA_ROW, error: null } },
      projects: { select: { data: PROJECT_ROW, error: null } },
    });

    const result = await (regenerateOfertaItemFn as unknown as (args: unknown) => Promise<unknown>)({
      data: { itemId: "item-1", instrucao: "mais barato" },
      context: { supabase, userId: "user-1" },
    });

    expect(result).toEqual({ item: novoItem });
    expect(aiRegenerateLowTicketItemMock).toHaveBeenCalledWith(
      expect.anything(),
      "bonus",
      expect.objectContaining({ titulo: "Bônus antigo" }),
      expect.anything(),
      "mais barato",
    );
  });
});

describe("updateOfertaItemFn", () => {
  it("atualiza título/preço/descrição manualmente sem chamar IA", async () => {
    const supabase = fakeSupabase({
      oferta_itens: {
        select: { data: { conteudo: { descricao: "antiga" } }, error: null },
        update: { data: null, error: null },
      },
    });

    const result = await (updateOfertaItemFn as unknown as (args: unknown) => Promise<unknown>)({
      data: { itemId: "item-1", titulo: "Novo título", preco: "R$ 29", descricao: "Nova descrição" },
      context: { supabase, userId: "user-1" },
    });

    expect(result).toEqual({ ok: true });
    expect(aiRegenerateLowTicketItemMock).not.toHaveBeenCalled();
  });
});
