"use client";

import { AlertTriangle, Bookmark, BookmarkCheck, Star } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { ScoreBadge } from "@/components/results/score-badge";
import { useAction } from "@/hooks/use-action";
import { resolveInactive, setSaved, toggleFavorite, updateStage } from "@/lib/crm/actions";
import { STAGE_LABELS } from "@/lib/search/results";
import type { Enums } from "@/lib/supabase/database.types";

export function ProspectHeader({
  company,
  isFavorite,
  canEdit,
}: {
  company: {
    id: string;
    name: string;
    sector: string | null;
    city: string | null;
    score: number;
    stage: Enums<"prospect_stage">;
    isSaved: boolean;
    possiblyInactive: boolean;
    verified: boolean;
  };
  isFavorite: boolean;
  canEdit: boolean;
}) {
  const { run, isPending, error } = useAction();

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3">
          <ScoreBadge score={company.score} className="h-12 min-w-14 text-xl" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{company.name}</h1>
            <p className="text-sm text-muted-foreground">{[company.sector, company.city].filter(Boolean).join(" · ") || "Sin sector ni ubicación"}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {company.verified ? (
                <Badge variant="success">Datos verificados</Badge>
              ) : (
                <Badge variant="warning">Hay datos sin verificar</Badge>
              )}
              {company.isSaved && <Badge>Guardado</Badge>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect
            aria-label="Etapa comercial"
            value={company.stage}
            disabled={!canEdit || isPending}
            onChange={(event) => run(() => updateStage(company.id, event.target.value as Enums<"prospect_stage">))}
            className="w-40"
          >
            {Object.entries(STAGE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
          <Button variant="outline" disabled={isPending} onClick={() => run(() => toggleFavorite(company.id, !isFavorite))}>
            <Star className={isFavorite ? "fill-primary text-primary" : undefined} />
            {isFavorite ? "Favorito" : "Añadir a favoritos"}
          </Button>
          <Button variant="outline" disabled={!canEdit || isPending} onClick={() => run(() => setSaved(company.id, !company.isSaved))}>
            {company.isSaved ? <BookmarkCheck className="text-primary" /> : <Bookmark />}
            {company.isSaved ? "Guardado" : "Guardar"}
          </Button>
        </div>
      </div>

      {company.possiblyInactive && company.stage !== "discarded" && (
        <div className="flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            Hay indicios de que este negocio podría estar inactivo. ¿Qué quieres hacer?
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={!canEdit || isPending} onClick={() => run(() => resolveInactive(company.id, "keep"))}>
              Sigue activo
            </Button>
            <Button size="sm" variant="destructive" disabled={!canEdit || isPending} onClick={() => run(() => resolveInactive(company.id, "discard"))}>
              Descartar
            </Button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
