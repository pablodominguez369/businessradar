"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Brain, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { requestDeepAnalysis } from "./deep-analysis-card";

type State =
  | { phase: "idle" }
  | { phase: "running"; done: number; total: number }
  | { phase: "done"; analyzed: number; message?: string }
  | { phase: "error"; message: string };

/** Runs the AI deep analysis over the most promising prospects of a search, one at a time. */
export function BulkAiAnalysis({ searchId, autoStart }: { searchId: string; autoStart: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ phase: "idle" });
  const started = useRef(false);
  const cancelled = useRef(false);

  const start = useCallback(async () => {
    cancelled.current = false;
    setState({ phase: "running", done: 0, total: 0 });
    const response = await fetch(`/api/searches/${searchId}/ai-candidates`);
    const data = (await response.json().catch(() => ({}))) as { ids?: string[]; error?: string };
    if (!response.ok || !data.ids) {
      setState({ phase: "error", message: data.error ?? `Error HTTP ${response.status}` });
      return;
    }
    if (data.ids.length === 0) {
      setState({ phase: "done", analyzed: 0, message: "Los mejores prospectos de esta búsqueda ya tienen análisis reciente." });
      return;
    }
    let analyzed = 0;
    for (const [index, id] of data.ids.entries()) {
      if (cancelled.current) break;
      setState({ phase: "running", done: index, total: data.ids.length });
      try {
        await requestDeepAnalysis(id);
        analyzed += 1;
      } catch (error) {
        setState({
          phase: "done",
          analyzed,
          message: `Se detuvo tras ${analyzed} análisis: ${error instanceof Error ? error.message : "error"}`,
        });
        router.refresh();
        return;
      }
      // Gentle pace for the free tier's per-minute limit.
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    setState({ phase: "done", analyzed });
    router.refresh();
  }, [router, searchId]);

  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true;
      void start();
    }
  }, [autoStart, start]);

  if (state.phase === "running") {
    return (
      <div className="grid gap-2 rounded-lg border p-3 text-sm" aria-live="polite">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin text-primary" />
            {state.total ? `Análisis profundo con IA · ${state.done} de ${state.total}` : "Preparando el análisis con IA…"}
          </span>
          <Button variant="ghost" size="sm" onClick={() => (cancelled.current = true)}>
            Detener
          </Button>
        </div>
        <Progress value={state.total ? (100 * state.done) / state.total : 5} />
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={() => void start()}>
        <Brain />
        Análisis profundo con IA
      </Button>
      <span className="text-xs text-muted-foreground">
        {state.phase === "error"
          ? state.message
          : state.phase === "done"
            ? (state.message ?? `Listo: ${state.analyzed} prospectos analizados. Lo verás en cada ficha.`)
            : "Analiza con IA los 10 mejores prospectos de esta búsqueda."}
      </span>
    </div>
  );
}
