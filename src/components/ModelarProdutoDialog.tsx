import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BookOpen, GraduationCap, Target, ListChecks, Smartphone, Loader2 } from "lucide-react";

export type ProductFormat = "ebook" | "curso" | "desafio" | "protocolo" | "aplicativo";

export const PRODUCT_FORMATS: {
  value: ProductFormat;
  label: string;
  description: string;
  icon: typeof BookOpen;
  manual?: boolean;
}[] = [
  {
    value: "ebook",
    label: "eBook",
    description: "PDF estruturado em capítulos, pronto para vender ou usar como isca.",
    icon: BookOpen,
  },
  {
    value: "curso",
    label: "Curso",
    description: "Conteúdo em módulos e aulas, com estrutura de progresso.",
    icon: GraduationCap,
  },
  {
    value: "desafio",
    label: "Desafio",
    description: "Programa guiado por dias, com tarefas e metas diárias.",
    icon: Target,
  },
  {
    value: "protocolo",
    label: "Protocolo",
    description: "Passo a passo prático e objetivo para um resultado específico.",
    icon: ListChecks,
  },
  {
    value: "aplicativo",
    label: "Aplicativo",
    description:
      "Esqueleto de app via Craft Anything. Requer execução local (CLI) — não é gerado automaticamente ainda.",
    icon: Smartphone,
    manual: true,
  },
];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (format: ProductFormat) => void;
  confirming?: boolean;
};

export function ModelarProdutoDialog({ open, onOpenChange, onConfirm, confirming }: Props) {
  const [format, setFormat] = useState<ProductFormat>("ebook");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Modelar Produto</DialogTitle>
          <DialogDescription>
            Escolha o formato do produto que será criado a partir desta oferta.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          {PRODUCT_FORMATS.map((f) => {
            const active = format === f.value;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setFormat(f.value)}
                className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition ${
                  active
                    ? "border-primary bg-primary/5"
                    : "border-border/60 hover:border-primary/40"
                }`}
              >
                <div className="flex items-center gap-2">
                  <f.icon className="h-4 w-4 text-primary" />
                  <span className="text-sm font-semibold">{f.label}</span>
                  {f.manual && (
                    <Badge variant="outline" className="text-[10px]">
                      Manual
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{f.description}</p>
              </button>
            );
          })}
        </div>
        <Button
          className="mt-2 w-full text-primary-foreground"
          style={{ background: "var(--gradient-primary)" }}
          disabled={confirming}
          onClick={() => onConfirm(format)}
        >
          {confirming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {confirming ? "Modelando…" : "Continuar"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
