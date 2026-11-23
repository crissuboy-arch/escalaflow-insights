import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callPageForge, PageForgeError, type PageForgeBrief } from "./pageforge.server";
import { recordAi } from "./ai/history.server";

const InputSchema = z.object({ projectId: z.string().uuid() });

export const generateSalesPageViaPageForge = createServerFn({ method: "POST" })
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
    const brief: PageForgeBrief = {
      projectName: (row.title as string) ?? undefined,
      productName: (b.title as string) || (row.title as string) || undefined,
      description: (b.subtitle as string) || (b.promise as string) || undefined,
      niche: (row.niche as string) || (b.niche as string) || undefined,
      audience: (b.avatar as string) || undefined,
      offer: (b.promise as string) || undefined,
      mechanism: (b.uniqueMechanism as string) || undefined,
      pains: Array.isArray(b.pains) ? (b.pains as string[]) : undefined,
      benefits: Array.isArray(b.desires) ? (b.desires as string[]) : undefined,
      language: "pt-BR",
    };

    let html: string;
    try {
      const result = await callPageForge(brief);
      html = result.html;
    } catch (e) {
      const message = e instanceof PageForgeError ? e.message : "Falha ao gerar página via PageForge";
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
    await supabase
      .from("projects")
      .update({
        meta: {
          ...existingMeta,
          salesPageForge: { html, generatedAt: new Date().toISOString() },
        } as never,
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id", data.projectId)
      .eq("user_id", userId);

    await recordAi(supabase, userId, {
      projectId: data.projectId,
      module: "salesPageForge",
      prompt: { brief },
      response: { htmlLength: html.length },
    });

    return { html };
  });
