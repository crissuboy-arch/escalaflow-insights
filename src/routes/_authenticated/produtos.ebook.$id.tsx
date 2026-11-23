import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, BookOpen, Download, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { loadEbookDraft } from "@/lib/ebook.functions";
import { renderMarkdownSafe, stripMarkdown } from "@/lib/ebook/preview";
import { generateEbookPDF, type PdfChapter, type PdfState } from "@/lib/pdf-generator";
import { getTemplate } from "@/lib/ebook/template-master";

export const Route = createFileRoute("/_authenticated/produtos/ebook/$id")({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/login" });
  },
  component: EbookViewerPage,
});

type EbookChapter = { title: string; markdown: string; imageUrl: string | null };

type EbookRow = {
  id: string;
  title: string;
  subtitle: string | null;
  niche: string | null;
  cover_url: string | null;
  chapter_count: number | null;
  status: string | null;
  briefing: Record<string, unknown> | null;
  chapters: EbookChapter[] | null;
};

function EbookViewerPage() {
  const { id } = Route.useParams();
  const load = useServerFn(loadEbookDraft);
  const [ebook, setEbook] = useState<EbookRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load({ data: { id } })
      .then((row) => {
        if (active) setEbook(row as unknown as EbookRow);
      })
      .catch((e) => {
        toast.error(e instanceof Error ? e.message : "Falha ao carregar ebook");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function onExportPdf() {
    if (!ebook) return;
    setExporting(true);
    try {
      const template = getTemplate("low-ticket");
      if (!template) throw new Error("Template de exportação indisponível");
      const briefing = (ebook.briefing ?? {}) as Record<string, string>;
      const pdfChapters: PdfChapter[] = (ebook.chapters ?? []).map((ch, i) => ({
        id: String(i),
        title: ch.title,
        body: stripMarkdown(ch.markdown ?? ""),
        images: ch.imageUrl ? [{ dataUrl: ch.imageUrl, aspectRatio: 16 / 9 }] : undefined,
      }));
      const state: PdfState = {
        title: ebook.title,
        subtitle: ebook.subtitle ?? "",
        author: "ScalaFlow",
        coverUrl: ebook.cover_url ?? "",
        chapters: pdfChapters,
        cta: {
          headline: briefing.promise || "Continue aplicando o que você aprendeu",
          body: briefing.uniqueMechanism || "",
          buttonText: "Saiba mais",
          urgency: "",
        },
        finalPage: briefing.promise || "Obrigado por chegar até aqui.",
      };
      await generateEbookPDF(state, template);
      toast.success("PDF exportado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao exportar PDF");
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!ebook) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
        <h2 className="text-2xl font-bold">Ebook não encontrado</h2>
        <Button asChild>
          <Link to="/projetos" search={{} as never}>
            Voltar para Projetos
          </Link>
        </Button>
      </div>
    );
  }

  const chapters = ebook.chapters ?? [];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/projetos" search={{} as never}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{ebook.title}</h1>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {ebook.niche ? <Badge variant="secondary">{ebook.niche}</Badge> : null}
              <Badge variant="outline">{chapters.length} capítulos</Badge>
              {ebook.status ? <Badge variant="outline">{ebook.status}</Badge> : null}
            </div>
          </div>
        </div>
        <Button onClick={onExportPdf} disabled={exporting || chapters.length === 0}>
          {exporting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Download className="mr-2 h-4 w-4" />
          )}
          {exporting ? "Gerando PDF…" : "Exportar PDF"}
        </Button>
      </div>

      {ebook.cover_url ? (
        <Card className="overflow-hidden border-border/60">
          <img src={ebook.cover_url} alt={ebook.title} className="h-56 w-full object-cover" />
        </Card>
      ) : null}

      {ebook.subtitle ? <p className="text-muted-foreground">{ebook.subtitle}</p> : null}

      {chapters.length === 0 ? (
        <Card className="border-dashed border-border/60">
          <CardContent className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
            <BookOpen className="h-8 w-8" />
            Este ebook ainda não tem capítulos gerados.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {chapters.map((ch, i) => (
            <Card key={i} className="border-border/60">
              <CardHeader>
                <CardTitle className="text-base">
                  Capítulo {i + 1} — {ch.title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {ch.imageUrl ? (
                  <img
                    src={ch.imageUrl}
                    alt={ch.title}
                    className="mb-3 max-h-56 w-full rounded-md object-cover"
                  />
                ) : null}
                <div
                  className="prose prose-sm dark:prose-invert max-w-none"
                  dangerouslySetInnerHTML={{ __html: renderMarkdownSafe(ch.markdown) }}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
