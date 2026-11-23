import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { renderPinkLogicCarouselSlide, PinkLogicError } from "./pinklogic.server";
import { recordAi } from "./ai/history.server";

const InputSchema = z.object({ projectId: z.string().uuid() });

export const generateCreativeViaPinkLogic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof InputSchema>) => InputSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("projects")
      .select("id, title, niche, briefing, meta")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .single();
    if (error) throw new Error(error.message);

    const b = (row.briefing ?? {}) as Record<string, unknown>;
    const title = (b.title as string) || (row.title as string) || "Oferta";
    const promise = (b.promise as string) || "";
    const mechanism = (b.uniqueMechanism as string) || "";
    const pains = Array.isArray(b.pains) ? (b.pains as string[]) : [];
    const desires = Array.isArray(b.desires) ? (b.desires as string[]) : [];
    const items = [
      promise ? { title: "Promessa", body: promise } : null,
      pains[0] ? { title: "Dor", body: pains[0] } : null,
      desires[0] ? { title: "Desejo", body: desires[0] } : null,
      mechanism ? { title: "Mecanismo", body: mechanism } : null,
    ].filter((x): x is { title: string; body: string } => x != null);

    let imageDataUrl: string;
    try {
      const result = await renderPinkLogicCarouselSlide({
        title,
        items,
        footer: (row.niche as string) ?? undefined,
      });
      imageDataUrl = result.imageDataUrl;
    } catch (e) {
      const message =
        e instanceof PinkLogicError ? e.message : "Falha ao gerar criativo via Pink Logic";
      throw new Error(message);
    }

    const { data: fresh } = await supabase
      .from("projects")
      .select("meta")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .single();
    const existingMeta = ((fresh as { meta?: Record<string, unknown> } | null)?.meta ?? {}) as Record<
      string,
      unknown
    >;
    const existingList = Array.isArray(existingMeta.creativesPinkLogic)
      ? (existingMeta.creativesPinkLogic as unknown[])
      : [];
    const entry = { imageDataUrl, title, createdAt: new Date().toISOString() };
    await supabase
      .from("projects")
      .update({
        meta: { ...existingMeta, creativesPinkLogic: [...existingList, entry] } as never,
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id", data.projectId)
      .eq("user_id", userId);

    await recordAi(supabase, userId, {
      projectId: data.projectId,
      module: "creativePinkLogic",
      prompt: { title, items },
      response: { ok: true },
    });

    return { imageDataUrl };
  });
