import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, LayoutTemplate, RefreshCw, Globe, Download } from "lucide-react";
import { generateSalesPage } from "@/lib/sales-page.functions";
import type { SalesPage } from "@/lib/sales-page.server";
import { SalesPageResult } from "@/components/pipeline/SalesPageResult";
import { generateSalesPageViaPageForge } from "@/lib/pageforge.functions";

type Prompts = {
  lovable: string;
  googleAiStudio: string;
  html: string;
  v0: string;
  claude: string;
};

export function SalesPageTab({
  projectId,
  initial,
  initialPageForgeHtml,
  onSaved,
  onSavedPageForge,
  onNext,
}: {
  projectId: string;
  initial: { page: SalesPage; prompts: Prompts } | null;
  initialPageForgeHtml?: string | null;
  onSaved?: (data: { page: SalesPage; prompts: Prompts }) => void;
  onSavedPageForge?: (html: string) => void;
  onNext?: () => void;
}) {
  const generate = useServerFn(generateSalesPage);
  const generateViaPageForge = useServerFn(generateSalesPageViaPageForge);
  const [state, setState] = useState<{ page: SalesPage; prompts: Prompts } | null>(initial);
  const [busy, setBusy] = useState(false);
  const [pageForgeHtml, setPageForgeHtml] = useState<string | null>(initialPageForgeHtml ?? null);
  const [pageForgeBusy, setPageForgeBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const r = await generate({ data: { kind: "project", projectId } });
      const next = { page: r.page, prompts: r.prompts };
      setState(next);
      onSaved?.(next);
      toast.success("Página de venda gerada e salva no projeto.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar página");
    } finally {
      setBusy(false);
    }
  }

  async function runPageForge() {
    setPageForgeBusy(true);
    try {
      const r = await generateViaPageForge({ data: { projectId } });
      setPageForgeHtml(r.html);
      onSavedPageForge?.(r.html);
      toast.success("Página real gerada pelo PageForge.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar via PageForge");
    } finally {
      setPageForgeBusy(false);
    }
  }

  function downloadPageForgeHtml() {
    if (!pageForgeHtml) return;
    const blob = new Blob([pageForgeHtml], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pagina-de-vendas.html";
    a.click();
    URL.revokeObjectURL(url);
  }

  function openPageForgeInNewTab() {
    if (!pageForgeHtml) return;
    const blob = new Blob([pageForgeHtml], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-4">
      {!state ? (
        <Card>
          <CardContent className="space-y-3 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <LayoutTemplate className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">Página de Venda</p>
                <p className="text-xs text-muted-foreground">
                  Estrutura em blocos: Hero · Dor · Promessa · Mecanismo · Benefícios ·
                  Prova · Oferta · Bônus · Garantia · FAQ · CTA + prompts para IA externa.
                </p>
              </div>
            </div>
            <Button onClick={run} disabled={busy}>
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <LayoutTemplate className="mr-2 h-4 w-4" />
              )}
              Gerar Página com IA
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex justify-end">
            <Button onClick={run} disabled={busy} variant="outline" size="sm">
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              Regenerar
            </Button>
          </div>
          <SalesPageResult page={state.page} prompts={state.prompts} />
        </>
      )}

      <Card className="border-border/60">
        <CardContent className="space-y-3 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold">Página Real Exportável (PageForge)</p>
              <p className="text-xs text-muted-foreground">
                Chama o PageForge AI (serviço externo já publicado) e devolve um HTML
                estático completo, pronto para baixar e hospedar — não é um prompt, é a
                página pronta.
              </p>
            </div>
          </div>
          <Button onClick={runPageForge} disabled={pageForgeBusy}>
            {pageForgeBusy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Globe className="mr-2 h-4 w-4" />
            )}
            {pageForgeBusy ? "Gerando (pode levar até 1 min)…" : "Gerar Página com PageForge"}
          </Button>
          {pageForgeHtml ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Button onClick={downloadPageForgeHtml} variant="secondary" size="sm">
                  <Download className="mr-2 h-4 w-4" /> Baixar HTML
                </Button>
                <Button onClick={openPageForgeInNewTab} variant="outline" size="sm">
                  Abrir em nova aba
                </Button>
              </div>
              <iframe
                title="Prévia da página gerada pelo PageForge"
                srcDoc={pageForgeHtml}
                sandbox=""
                className="h-96 w-full rounded-md border border-border/60"
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {onNext && (
        <div className="flex justify-end pt-2 border-t border-border/40">
          <Button onClick={onNext}>Continuar → Checkout & Oferta</Button>
        </div>
      )}
    </div>
  );
}
