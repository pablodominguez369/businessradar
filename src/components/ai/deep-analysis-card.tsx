"use client";

import { useState } from "react";
import { Brain, Loader2, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DeepAnalysis } from "@/lib/ai/schemas";
import { SERVICES } from "@/lib/domain/services";

const PRIORITY_VARIANT = { alta: "success", media: "warning", baja: "secondary" } as const;

export async function requestDeepAnalysis(companyId: string): Promise<DeepAnalysis> {
  const response = await fetch(`/api/companies/${companyId}/ai-analysis`, { method: "POST" });
  const data = (await response.json().catch(() => ({}))) as { analysis?: DeepAnalysis; error?: string };
  if (!response.ok || !data.analysis) throw new Error(data.error ?? `Error HTTP ${response.status}`);
  return data.analysis;
}

export function DeepAnalysisCard({
  companyId,
  initial,
  canEdit,
  aiConfigured,
}: {
  companyId: string;
  initial: DeepAnalysis | null;
  canEdit: boolean;
  aiConfigured: boolean;
}) {
  const [analysis, setAnalysis] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setAnalysis(await requestDeepAnalysis(companyId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo analizar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Brain className="size-5 text-primary" />
          Análisis profundo con IA
        </CardTitle>
        <CardDescription>
          La IA lee su web y los datos públicos del negocio. Son conclusiones orientativas: revísalas antes de usarlas.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {!aiConfigured && (
          <p className="text-muted-foreground">La IA no está configurada. Añade GEMINI_API_KEY en Vercel para activarla.</p>
        )}

        {analysis && (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant={PRIORITY_VARIANT[analysis.confidence]}>Confianza {analysis.confidence}</Badge>
              <span>
                {new Date(analysis.generatedAt).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                {analysis.websiteRead ? "leyendo su web" : "sin web disponible"}
              </span>
            </div>
            <p>{analysis.summary}</p>
            {analysis.digital_presence && (
              <div className="grid gap-1">
                <h4 className="font-medium">Presencia digital</h4>
                <p className="text-muted-foreground">{analysis.digital_presence}</p>
              </div>
            )}
            {analysis.problems.length > 0 && (
              <div className="grid gap-2">
                <h4 className="font-medium">Problemas detectados</h4>
                <ul className="grid gap-2">
                  {analysis.problems.map((problem, index) => (
                    <li key={index} className="rounded-lg border p-3">
                      <div className="flex items-center gap-2 font-medium">
                        {problem.title}
                        <Badge variant={problem.kind === "hecho" ? "success" : "outline"}>{problem.kind}</Badge>
                      </div>
                      <p className="text-muted-foreground">{problem.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {analysis.opportunities.length > 0 && (
              <div className="grid gap-2">
                <h4 className="font-medium">Qué ofrecerle</h4>
                <ul className="grid gap-2">
                  {analysis.opportunities.map((item, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <Badge variant={PRIORITY_VARIANT[item.priority]}>{item.priority}</Badge>
                      <span>
                        <strong>{SERVICES[item.service].short}:</strong> {item.reason}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {analysis.sales_arguments.length > 0 && (
              <div className="grid gap-1">
                <h4 className="font-medium">Argumentos de venta</h4>
                <ul className="list-disc pl-5 text-muted-foreground">
                  {analysis.sales_arguments.map((argument, index) => (
                    <li key={index}>{argument}</li>
                  ))}
                </ul>
              </div>
            )}
            {analysis.opening_line && (
              <div className="grid gap-1">
                <h4 className="font-medium">Primera frase sugerida</h4>
                <p className="rounded-lg bg-muted p-3 italic">{analysis.opening_line}</p>
              </div>
            )}
            {analysis.questions.length > 0 && (
              <div className="grid gap-1">
                <h4 className="font-medium">Preguntas para la primera llamada</h4>
                <ul className="list-disc pl-5 text-muted-foreground">
                  {analysis.questions.map((question, index) => (
                    <li key={index}>{question}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {error && <p className="text-destructive">{error}</p>}
        {canEdit && aiConfigured && (
          <Button variant={analysis ? "outline" : "default"} disabled={busy} onClick={() => void run()} className="w-fit">
            {busy ? <Loader2 className="animate-spin" /> : analysis ? <RefreshCw /> : <Brain />}
            {busy ? "Analizando… (hasta 1 minuto)" : analysis ? "Repetir análisis" : "Analizar con IA"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
