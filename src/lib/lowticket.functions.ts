import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  aiGenerateLowTicketOffer,
  aiRegenerateLowTicketItem,
  type LowTicketContext,
  type LowTicketItemType,
} from "./lowticket.server";
import {
  aiDiagnosticarOferta,
  extrairConteudoPagina,
  type DiagnosticoOferta,
} from "./launchAnalyzer.server";
import { recordAi } from "./ai/history.server";

// As tabelas ofertas_lowticket/oferta_itens ainda não existem no schema
// gerado do Supabase (migração aditiva nova, sem typegen) — mesmo padrão de
// cast usado em facebook-viral.functions.ts para tabelas novas.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySupabase = any;

type OfertaRow = {
  id: string;
  project_id: string;
  titulo: string;
  promessa: string | null;
  preco: string | null;
  preco_ancora: string | null;
  garantia: string | null;
  url_referencia: string | null;
  sinais_referencia: DiagnosticoOferta | null;
  status: string;
  erro_mensagem: string | null;
};

type ItemRow = {
  id: string;
  oferta_id: string;
  tipo: LowTicketItemType;
  posicao: number;
  titulo: string;
  preco: string | null;
  gatilho_psicologico: string | null;
  conteudo: { descricao?: string };
  status: string;
  erro_mensagem: string | null;
};

async function loadProjectContext(
  sb: AnySupabase,
  userId: string,
  projectId: string,
): Promise<LowTicketContext & { title: string }> {
  const { data: row, error } = await sb
    .from("projects")
    .select("title, niche, briefing")
    .eq("id", projectId)
    .eq("user_id", userId)
    .single();
  if (error) throw new Error(error.message);
  const b = (row.briefing ?? {}) as Record<string, unknown>;
  return {
    title: row.title as string,
    productName: (b.title as string) || (row.title as string) || "Produto",
    niche: (row.niche as string) || (b.niche as string) || undefined,
    audience: (b.avatar as string) || undefined,
    promise: (b.promise as string) || undefined,
    price: undefined,
    dores: Array.isArray(b.pains) ? (b.pains as string[]) : undefined,
    desejos: Array.isArray(b.desires) ? (b.desires as string[]) : undefined,
  };
}

/** Busca a oferta do projeto ou cria uma nova. Trata a corrida entre dois
 *  pedidos concorrentes (ex.: duplo clique): o insert pode falhar com 23505
 *  (unique_violation em ofertas_lowticket_project_unique) quando o outro
 *  pedido já criou a linha entre o select e o insert — nesse caso, busca de
 *  novo em vez de propagar o erro. */
async function findOrCreateOferta(
  sb: AnySupabase,
  userId: string,
  projectId: string,
  select: string,
): Promise<OfertaRow> {
  const { data: existing } = await sb
    .from("ofertas_lowticket")
    .select(select)
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (existing) return existing as OfertaRow;

  const { data: created, error: createErr } = await sb
    .from("ofertas_lowticket")
    .insert({ user_id: userId, project_id: projectId, status: "pendente" })
    .select(select)
    .single();
  if (!createErr) return created as OfertaRow;

  if (createErr.code === "23505") {
    const { data: afterRace, error: raceErr } = await sb
      .from("ofertas_lowticket")
      .select(select)
      .eq("project_id", projectId)
      .eq("user_id", userId)
      .single();
    if (!raceErr && afterRace) return afterRace as OfertaRow;
  }
  throw new Error(createErr.message);
}

function ctxFromOferta(base: LowTicketContext & { title: string }, oferta: OfertaRow): LowTicketContext {
  const sinais = oferta.sinais_referencia;
  return {
    productName: oferta.titulo || base.productName,
    niche: base.niche,
    audience: base.audience,
    promise: oferta.promessa || base.promise,
    price: oferta.preco || base.price,
    dores: sinais?.dores?.length ? sinais.dores : base.dores,
    desejos: sinais?.desejos?.length ? sinais.desejos : base.desejos,
    beneficios: sinais?.beneficios,
    objecoesNaoRespondidas: sinais?.objecoesNaoRespondidas,
  };
}

// ─── Módulo 1: análise de página de referência por URL ────────────────────────

export const analyzeReferenceUrlFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; url: string }) =>
    z.object({ projectId: z.string().uuid(), url: z.string().url() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const sb = context.supabase as AnySupabase;

    const oferta = await findOrCreateOferta(sb, userId, data.projectId, "id");
    const ofertaId = oferta.id;

    try {
      const conteudo = await extrairConteudoPagina(data.url);
      const diagnostico = await aiDiagnosticarOferta(conteudo);

      await sb
        .from("ofertas_lowticket")
        .update({
          url_referencia: data.url,
          sinais_referencia: diagnostico,
          titulo: diagnostico.produto || undefined,
          promessa: diagnostico.promessaPrincipal || undefined,
          status: "pendente",
          erro_mensagem: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", ofertaId)
        .eq("user_id", userId);

      await recordAi(sb, userId, {
        projectId: data.projectId,
        module: "lowticket",
        prompt: { url: data.url },
        response: diagnostico,
      });

      return { ofertaId, sinais: diagnostico };
    } catch (e) {
      const message = e instanceof Error ? e.message : "Falha ao analisar a página de referência";
      await sb
        .from("ofertas_lowticket")
        .update({ status: "erro", erro_mensagem: message })
        .eq("id", ofertaId)
        .eq("user_id", userId);
      throw new Error(message);
    }
  });

// ─── Carregar / criar a oferta do projeto ─────────────────────────────────────

export const loadOfertaLowTicketFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const sb = context.supabase as AnySupabase;
    const { data: oferta, error } = await sb
      .from("ofertas_lowticket")
      .select("*")
      .eq("project_id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!oferta) return { oferta: null, itens: [] };

    const { data: itens, error: itensErr } = await sb
      .from("oferta_itens")
      .select("*")
      .eq("oferta_id", (oferta as OfertaRow).id)
      .order("tipo")
      .order("posicao");
    if (itensErr) throw new Error(itensErr.message);

    return { oferta: oferta as OfertaRow, itens: (itens ?? []) as ItemRow[] };
  });

// ─── Módulo 2: gerar a oferta completa (1 principal + 3 bumps + 4 bônus) ──────

export const generateLowTicketOfferFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const sb = context.supabase as AnySupabase;

    const oferta = await findOrCreateOferta(sb, userId, data.projectId, "*");

    await sb
      .from("ofertas_lowticket")
      .update({ status: "processando", erro_mensagem: null })
      .eq("id", oferta.id)
      .eq("user_id", userId);

    try {
      const base = await loadProjectContext(sb, userId, data.projectId);
      const ctx = ctxFromOferta(base, oferta);
      const result = await aiGenerateLowTicketOffer(ctx);

      // Regenerar tudo: apaga itens antigos (se houver) e insere os 8 novos.
      await sb.from("oferta_itens").delete().eq("oferta_id", oferta.id);

      const rows = [
        {
          user_id: userId,
          oferta_id: oferta.id,
          tipo: "principal" as const,
          posicao: 0,
          titulo: result.principal.titulo,
          preco: result.principal.preco,
          gatilho_psicologico: result.principal.gatilhoPsicologico,
          conteudo: result.principal,
          status: "pronto",
        },
        ...result.orderBumps.map((item, i) => ({
          user_id: userId,
          oferta_id: oferta.id,
          tipo: "order_bump" as const,
          posicao: i,
          titulo: item.titulo,
          preco: item.preco,
          gatilho_psicologico: item.gatilhoPsicologico,
          conteudo: item,
          status: "pronto",
        })),
        ...result.bonus.map((item, i) => ({
          user_id: userId,
          oferta_id: oferta.id,
          tipo: "bonus" as const,
          posicao: i,
          titulo: item.titulo,
          preco: item.preco,
          gatilho_psicologico: item.gatilhoPsicologico,
          conteudo: item,
          status: "pronto",
        })),
      ];
      const { error: insErr } = await sb.from("oferta_itens").insert(rows);
      if (insErr) throw new Error(insErr.message);

      await sb
        .from("ofertas_lowticket")
        .update({
          titulo: result.principal.titulo,
          promessa: result.principal.promessa,
          preco: result.principal.preco,
          preco_ancora: result.principal.precoAncora,
          garantia: result.principal.garantia,
          status: "pronta",
          erro_mensagem: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", oferta.id)
        .eq("user_id", userId);

      await recordAi(sb, userId, {
        projectId: data.projectId,
        module: "lowticket",
        prompt: ctx,
        response: result,
      });

      return { ofertaId: oferta.id };
    } catch (e) {
      const message = e instanceof Error ? e.message : "Falha ao gerar a oferta";
      await sb
        .from("ofertas_lowticket")
        .update({ status: "erro", erro_mensagem: message })
        .eq("id", oferta.id)
        .eq("user_id", userId);
      throw new Error(message);
    }
  });

// ─── Regenerar 1 item só (preserva os outros 7) ───────────────────────────────

export const regenerateOfertaItemFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { itemId: string; instrucao?: string }) =>
    z.object({ itemId: z.string().uuid(), instrucao: z.string().max(500).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const sb = context.supabase as AnySupabase;

    const { data: item, error: itemErr } = await sb
      .from("oferta_itens")
      .select("*")
      .eq("id", data.itemId)
      .eq("user_id", userId)
      .single();
    if (itemErr) throw new Error(itemErr.message);
    const current = item as ItemRow;

    const { data: oferta, error: ofertaErr } = await sb
      .from("ofertas_lowticket")
      .select("*")
      .eq("id", current.oferta_id)
      .eq("user_id", userId)
      .single();
    if (ofertaErr) throw new Error(ofertaErr.message);

    const { data: siblings } = await sb
      .from("oferta_itens")
      .select("titulo")
      .eq("oferta_id", current.oferta_id)
      .neq("id", current.id);

    await sb
      .from("oferta_itens")
      .update({ status: "processando", erro_mensagem: null })
      .eq("id", current.id);

    try {
      const base = await loadProjectContext(sb, userId, (oferta as OfertaRow).project_id);
      const ctx = ctxFromOferta(base, oferta as OfertaRow);
      const result = await aiRegenerateLowTicketItem(
        ctx,
        current.tipo,
        {
          titulo: current.titulo,
          preco: current.preco ?? "",
          descricao: current.conteudo?.descricao ?? "",
        },
        (siblings ?? []) as Array<{ titulo: string }>,
        data.instrucao,
      );

      await sb
        .from("oferta_itens")
        .update({
          titulo: result.titulo,
          preco: result.preco,
          gatilho_psicologico: result.gatilhoPsicologico,
          conteudo: result,
          status: "pronto",
          erro_mensagem: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", current.id);

      await recordAi(sb, userId, {
        projectId: (oferta as OfertaRow).project_id,
        module: "lowticket",
        prompt: { tipo: current.tipo, instrucao: data.instrucao },
        response: result,
      });

      return { item: result };
    } catch (e) {
      const message = e instanceof Error ? e.message : "Falha ao regenerar este item";
      await sb
        .from("oferta_itens")
        .update({ status: "erro", erro_mensagem: message })
        .eq("id", current.id);
      throw new Error(message);
    }
  });

// ─── Edição manual (sem IA) ────────────────────────────────────────────────────

export const updateOfertaItemFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { itemId: string; titulo: string; preco: string; descricao: string }) =>
    z
      .object({
        itemId: z.string().uuid(),
        titulo: z.string().min(1),
        preco: z.string(),
        descricao: z.string(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const sb = context.supabase as AnySupabase;
    const { data: item, error } = await sb
      .from("oferta_itens")
      .select("conteudo")
      .eq("id", data.itemId)
      .eq("user_id", userId)
      .single();
    if (error) throw new Error(error.message);
    const conteudo = { ...((item as ItemRow).conteudo ?? {}), descricao: data.descricao };

    const { error: updErr } = await sb
      .from("oferta_itens")
      .update({
        titulo: data.titulo,
        preco: data.preco,
        conteudo,
        status: "pronto",
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.itemId)
      .eq("user_id", userId);
    if (updErr) throw new Error(updErr.message);

    return { ok: true };
  });
