"use client";

import { AlertTriangle, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import type { RunnerState } from "@/hooks/use-search-runner";
import { SOURCES } from "@/lib/sources/catalog";

/**
 * Shows the running search and, when a source fails or hits a limit, asks the user how to proceed.
 */
export function SearchProgress({
  state,
  onRetry,
  onResume,
  onViewResults,
  onDismiss,
  onCancel,
}: {
  state: RunnerState;
  onRetry: () => void;
  onResume: (searchId: string, pending: string[], found: number) => void;
  onViewResults: (searchId: string) => void;
  onDismiss: () => void;
  onCancel: () => void;
}) {
  if (state.phase === "querying" || state.phase === "analyzing") {
    const label =
      state.phase === "querying"
        ? {
            planning: "Localizando la zona…",
            overpass: "Consultando negocios en OpenStreetMap desde tu navegador…",
            saving: "Puntuando y guardando prospectos…",
          }[state.step ?? "planning"]
        : `Analizando webs oficiales · ${state.done} de ${state.total}`;
    const value = state.phase === "querying" ? { planning: 5, overpass: 10, saving: 15 }[state.step ?? "planning"] : 15 + (85 * state.done) / Math.max(1, state.total);
    return (
      <div className="grid gap-3 rounded-xl border bg-card p-4" aria-live="polite">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin text-primary" />
            {label}
          </span>
          {state.phase === "analyzing" && (
            <Button variant="ghost" size="sm" onClick={onCancel}>
              Detener
            </Button>
          )}
        </div>
        <Progress value={value} />
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
        {state.message}
      </div>
    );
  }

  if (state.phase === "stopped") {
    const source = SOURCES[state.source];
    return (
      <Dialog open onOpenChange={(open) => !open && onDismiss()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-5 text-warning" />
              Búsqueda detenida
            </DialogTitle>
            <DialogDescription>
              {source.label}: {state.reason}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1 text-sm text-muted-foreground">
            <p>Límites de la fuente: {source.limits}</p>
            {state.found > 0 && <p>Hasta ahora se han guardado {state.found} prospectos completos.</p>}
            <p>¿Cómo quieres continuar?</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={onDismiss}>
              Cancelar
            </Button>
            {state.searchId && (
              <Button variant="outline" onClick={() => onViewResults(state.searchId!)}>
                Ver resultados parciales
              </Button>
            )}
            {state.pending && state.pending.length > 0 && state.searchId ? (
              <Button onClick={() => onResume(state.searchId!, state.pending!, state.found)}>Reintentar análisis</Button>
            ) : (
              <Button onClick={onRetry}>Reintentar</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return null;
}
