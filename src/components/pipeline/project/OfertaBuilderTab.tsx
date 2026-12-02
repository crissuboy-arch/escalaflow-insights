import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  Layers,
  Link2,
  Wand2,
  Pencil,
  RefreshCw,
  Check,
  X,
  AlertTriangle,
} from "lucide-react";
import {
  analyzeReferenceUrlFn,
  loadOfertaLowTicketFn,
  generateLowTicketOfferFn,
  regenerateOfertaItemFn,
  updateOfertaItemFn,
} from "@/lib/lowticket.functions";

type OfertaItem = {
  id: string;
  tipo: "principal" | "order_bump" | "bonus";
  posicao: number;
  titulo: string;
  preco: string | null;
  gatilho_psicologico: string | null;
  conteudo: { descricao?: string };
  status: string;
  erro_mensagem: string | null;
};

type Oferta = {
  id: string;
  titulo: string;
  promessa: string | null;
  preco: string | null;
  preco_ancora: string | null;
  garantia: string | null;
  url_referencia: string | null;
  status: string;
  erro_mensagem: string | null;
};

const TIPO_LABEL: Record<OfertaItem["tipo"], string> = {
  principal: "Produto principal",
  order_bump: "Order bump",
  bonus: "Bônus",
};

export function OfertaBuilderTab({ projectId }: { projectId: string }) {
  const loadOferta = useServerFn(loadOfertaLowTicketFn);
  const analyzeUrl = useServerFn(analyzeReferenceUrlFn);
  const generateOffer = useServerFn(generateLowTicketOfferFn);
  const regenerateItem = useServerFn(regenerateOfertaItemFn);
  const updateItem = useServerFn(updateOfertaItemFn);

  const [loading, setLoading] = useState(true);
  const [oferta, setOferta] = useState<Oferta | null>(null);
  const [itens, setItens] = useState<OfertaItem[]>([]);
  const [url, setUrl] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [generating, setGenerating] = useState(false);

  async function refresh() {
    const res = await loadOferta({ data: { projectId } });
    setOferta(res.oferta as Oferta | null);
    setItens((res.itens ?? []) as OfertaItem[]);
  }

  useEffect(() => {
    setLoading(true);
    refresh().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  async function handleAnalyze() {
    if (!url.trim()) return;
    setAnalyzing(true);
    try {
      await analyzeUrl({ data: { projectId, url: url.trim() } });
      toast.success("Página analisada — sinais da oferta capturados.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao analisar a página");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    try {
      await generateOffer({ data: { projectId } });
      toast.success("Oferta completa gerada: 1 produto + 3 order bumps + 4 bônus.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar a oferta");
      await refresh();
    } finally {
      setGenerating(false);
    }
  }

  async function handleRegenerate(itemId: string, instrucao?: string) {
    setItens((prev) => prev.map((i) => (i.id === itemId ? { ...i, status: "processando" } : i)));
    try {
      await regenerateItem({ data: { itemId, instrucao } });
      toast.success("Item regenerado.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao regenerar este item");
      await refresh();
    }
  }

  async function handleManualSave(itemId: string, titulo: string, preco: string, descricao: string) {
    try {
      await updateItem({ data: { itemId, titulo, preco, descricao } });
      toast.success("Item atualizado.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar");
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando construtor de oferta…
      </div>
    );
  }

  const principal = itens.find((i) => i.tipo === "principal");
  const bumps = itens.filter((i) => i.tipo === "order_bump").sort((a, b) => a.posicao - b.posicao);
  const bonus = itens.filter((i) => i.tipo === "bonus").sort((a, b) => a.posicao - b.posicao);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold">Construtor de Oferta Low Ticket</p>
              <p className="text-xs text-muted-foreground">
                1 produto principal + 3 order bumps + 4 bônus — gerado por IA, editável e
                regenerável item a item.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-border/40 pt-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Label className="mb-1.5 block text-xs uppercase tracking-wider text-muted-foreground">
                <Link2 className="mr-1 inline h-3 w-3" />
                Página de referência (opcional)
              </Label>
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://pagina-concorrente-ou-inspiracao.com"
              />
            </div>
            <Button variant="outline" onClick={handleAnalyze} disabled={analyzing || !url.trim()}>
              {analyzing ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="mr-2 h-4 w-4" />
              )}
              Analisar página
            </Button>
          </div>

          {oferta?.url_referencia && (
            <p className="text-xs text-muted-foreground">
              Última análise: <span className="font-medium">{oferta.url_referencia}</span>
            </p>
          )}

          <div className="flex items-center justify-between border-t border-border/40 pt-3">
            <div className="text-sm text-muted-foreground">
              {oferta ? (
                <Badge variant={oferta.status === "pronta" ? "default" : "outline"}>
                  Oferta: {oferta.status}
                </Badge>
              ) : (
                <Badge variant="outline">Nenhuma oferta gerada ainda</Badge>
              )}
            </div>
            <Button onClick={handleGenerate} disabled={generating}>
              {generating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="mr-2 h-4 w-4" />
              )}
              {itens.length > 0 ? "Gerar novamente (substitui tudo)" : "Gerar oferta completa"}
            </Button>
          </div>

          {oferta?.status === "erro" && oferta.erro_mensagem && (
            <ErrorBanner message={oferta.erro_mensagem} />
          )}
        </CardContent>
      </Card>

      {principal && (
        <OfertaItemCard
          item={principal}
          onRegenerate={handleRegenerate}
          onSave={handleManualSave}
          highlight
        />
      )}

      {bumps.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Order bumps ({bumps.length})
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {bumps.map((item) => (
              <OfertaItemCard
                key={item.id}
                item={item}
                onRegenerate={handleRegenerate}
                onSave={handleManualSave}
              />
            ))}
          </div>
        </div>
      )}

      {bonus.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Bônus ({bonus.length})
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {bonus.map((item) => (
              <OfertaItemCard
                key={item.id}
                item={item}
                onRegenerate={handleRegenerate}
                onSave={handleManualSave}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

function OfertaItemCard({
  item,
  onRegenerate,
  onSave,
  highlight,
}: {
  item: OfertaItem;
  onRegenerate: (itemId: string, instrucao?: string) => Promise<void>;
  onSave: (itemId: string, titulo: string, preco: string, descricao: string) => Promise<void>;
  highlight?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [instrucaoOpen, setInstrucaoOpen] = useState(false);
  const [instrucao, setInstrucao] = useState("");
  const [titulo, setTitulo] = useState(item.titulo);
  const [preco, setPreco] = useState(item.preco ?? "");
  const [descricao, setDescricao] = useState(item.conteudo?.descricao ?? "");
  const [saving, setSaving] = useState(false);

  const busy = item.status === "processando";

  async function save() {
    setSaving(true);
    try {
      await onSave(item.id, titulo, preco, descricao);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function regenerate() {
    await onRegenerate(item.id, instrucao.trim() || undefined);
    setInstrucao("");
    setInstrucaoOpen(false);
  }

  return (
    <Card className={highlight ? "border-primary/40" : undefined}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <Badge variant="secondary" className="text-[10px] uppercase tracking-wider">
            {TIPO_LABEL[item.tipo]}
          </Badge>
          {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          {item.status === "erro" && <AlertTriangle className="h-4 w-4 text-destructive" />}
        </div>

        {item.status === "erro" && item.erro_mensagem && <ErrorBanner message={item.erro_mensagem} />}

        {editing ? (
          <div className="space-y-2">
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Título" />
            <Input value={preco} onChange={(e) => setPreco(e.target.value)} placeholder="Preço" />
            <Textarea
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descrição"
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1 h-3.5 w-3.5" />}
                Salvar
              </Button>
              <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                <X className="mr-1 h-3.5 w-3.5" />
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div>
              <p className="font-semibold leading-tight">{item.titulo}</p>
              {item.preco && <p className="text-sm text-primary">{item.preco}</p>}
            </div>
            {item.conteudo?.descricao && (
              <p className="text-sm text-muted-foreground">{item.conteudo.descricao}</p>
            )}
            {item.gatilho_psicologico && (
              <p className="text-xs italic text-muted-foreground">
                Gatilho: {item.gatilho_psicologico}
              </p>
            )}

            {instrucaoOpen ? (
              <div className="space-y-2 rounded-lg border border-border/50 p-2">
                <Textarea
                  rows={2}
                  value={instrucao}
                  onChange={(e) => setInstrucao(e.target.value)}
                  placeholder="Instrução para a nova versão (opcional)"
                />
                <div className="flex gap-2">
                  <Button size="sm" onClick={regenerate} disabled={busy}>
                    <RefreshCw className="mr-1 h-3.5 w-3.5" />
                    Confirmar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setInstrucaoOpen(false)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2 border-t border-border/40 pt-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(true)} disabled={busy}>
                  <Pencil className="mr-1 h-3.5 w-3.5" />
                  Editar
                </Button>
                <Button size="sm" variant="outline" onClick={() => setInstrucaoOpen(true)} disabled={busy}>
                  <RefreshCw className="mr-1 h-3.5 w-3.5" />
                  Regenerar
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
