"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AlertTriangle, LayoutGrid, Map as MapIcon, Table2 } from "lucide-react";

import { BulkAiAnalysis } from "@/components/ai/bulk-ai-analysis";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SearchProgress } from "@/components/search/search-progress";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useSearchRunner } from "@/hooks/use-search-runner";
import { SECTOR_BY_ID } from "@/lib/domain/sectors";
import { ZONE_PRESETS } from "@/lib/domain/zones";
import {
  applyFilters,
  EMPTY_FILTERS,
  sortRows,
  type ResultFilters,
  type ResultRow,
  type SortState,
} from "@/lib/search/results";
import type { SearchRequest } from "@/lib/search/schema";
import { SOURCES, type SourceId } from "@/lib/sources/catalog";
import { createClient } from "@/lib/supabase/client";
import { ExpandDialog } from "./expand-dialog";
import { FilterBar } from "./filter-bar";
import { IncompleteSection } from "./incomplete-section";
import { ResultsCards } from "./results-cards";
import { ResultsCharts } from "./results-charts";
import { ResultsContext } from "./results-context";
import { ResultsTable } from "./results-table";

// Leaflet needs `window`: load the map only in the browser.
const ResultsMap = dynamic(() => import("./results-map"), {
  ssr: false,
  loading: () => <div className="h-full min-h-[360px] animate-pulse rounded-xl border bg-muted/40" />,
});

export type SearchSummary = {
  id: string;
  createdAt: string;
  status: string;
  stopReason: string | null;
  params: SearchRequest;
  targetCount: number;
  usage: Partial<Record<SourceId, number>>;
  pendingDuplicates: number;
};

const STATUS_LABELS: Record<string, string> = {
  running: "En curso",
  completed: "Completada",
  partial: "Resultados insuficientes",
  stopped: "Detenida",
  failed: "Error",
};

function zoneLabel(params: SearchRequest) {
  const preset = ZONE_PRESETS.find((zone) => zone.id === params.zone.presetId);
  const base = preset?.label ?? [params.zone.place, params.zone.province].filter(Boolean).join(", ");
  return params.zone.radiusKm ? `${base} · ${params.zone.radiusKm} km` : base;
}

export function ResultsView({
  search,
  rows: initialRows,
  autoAi = false,
}: {
  search: SearchSummary;
  rows: ResultRow[];
  autoAi?: boolean;
}) {
  const router = useRouter();
  const runner = useSearchRunner();
  const [rows, setRows] = useState(initialRows);
  const [filters, setFilters] = useState<ResultFilters>({ ...EMPTY_FILTERS, ...(search.params.filters ?? {}) });
  const [sort, setSort] = useState<SortState>({ key: "score", desc: true });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [lastSelectSource, setLastSelectSource] = useState<"table" | "cards" | "map" | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // When the server sends fresh rows (router.refresh after an expansion), reset local state.
  const [sourceRows, setSourceRows] = useState(initialRows);
  if (sourceRows !== initialRows) {
    setSourceRows(initialRows);
    setRows(initialRows);
  }

  useEffect(() => {
    if (runner.state.phase === "done") {
      runner.reset();
      router.refresh();
    }
  }, [runner, router]);

  const complete = useMemo(() => rows.filter((row) => row.isComplete), [rows]);
  const incomplete = useMemo(() => rows.filter((row) => !row.isComplete), [rows]);
  const visible = useMemo(() => sortRows(applyFilters(complete, filters), sort), [complete, filters, sort]);
  const shortfall = Math.max(0, search.targetCount - complete.length);

  const toggleSaved = useCallback(async (row: ResultRow) => {
    setSaveError(null);
    const next = !row.isSaved;
    setRows((current) => current.map((item) => (item.id === row.id ? { ...item, isSaved: next } : item)));
    const { error } = await createClient().from("companies").update({ is_saved: next }).eq("id", row.id);
    if (error) {
      setRows((current) => current.map((item) => (item.id === row.id ? { ...item, isSaved: row.isSaved } : item)));
      setSaveError("No se pudo guardar el cambio. Inténtalo de nuevo.");
    }
  }, []);

  const contextValue = useMemo(
    () => ({
      rows: visible,
      selectedId,
      hoveredId,
      sort,
      setSort,
      lastSelectSource,
      hover: setHoveredId,
      select: (id: string | null, source: "table" | "cards" | "map") => {
        setSelectedId(id);
        setLastSelectSource(source);
      },
      toggleSaved,
    }),
    [visible, selectedId, hoveredId, sort, lastSelectSource, toggleSaved],
  );

  // Only one Leaflet map is mounted at a time: side panel on wide screens, tab on small ones.
  const wide = useMediaQuery("(min-width: 1280px)");
  const busy = runner.state.phase === "querying" || runner.state.phase === "analyzing";
  const isRadiusSearch = Boolean(search.params.zone.radiusKm ?? ZONE_PRESETS.find((zone) => zone.id === search.params.zone.presetId)?.defaultRadiusKm);

  return (
    <ResultsContext value={contextValue}>
      <div className="grid gap-6">
        <section className="grid gap-4 rounded-xl border bg-card p-4 md:p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="grid gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{zoneLabel(search.params)}</h2>
                <Badge variant={search.status === "completed" ? "success" : search.status === "partial" ? "warning" : "secondary"}>
                  {STATUS_LABELS[search.status] ?? search.status}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {search.params.sectorIds.map((id) => SECTOR_BY_ID[id]?.label ?? id).join(" · ")}
              </p>
              <p className="text-xs text-muted-foreground">
                {new Date(search.createdAt).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" })} · Consultas:{" "}
                {Object.entries(search.usage)
                  .map(([source, count]) => `${SOURCES[source as SourceId]?.label.split(" · ").pop() ?? source}: ${count}`)
                  .join(", ") || "—"}
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-4 text-center">
              <div>
                <dt className="text-xs text-muted-foreground">Objetivo</dt>
                <dd className="text-2xl font-semibold tabular-nums">{search.targetCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Encontrados</dt>
                <dd className="text-2xl font-semibold tabular-nums text-primary">{complete.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Incompletos</dt>
                <dd className="text-2xl font-semibold tabular-nums">{incomplete.length}</dd>
              </div>
            </dl>
          </div>

          <BulkAiAnalysis searchId={search.id} autoStart={autoAi} />

          {search.stopReason && (
            <p className="flex items-start gap-2 rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {search.stopReason}
            </p>
          )}

          {shortfall > 0 && (
            <div className="flex flex-col gap-3 rounded-lg border border-dashed p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Las fuentes gratuitas han devuelto {complete.length} de {search.targetCount} prospectos completos. Puedes ampliar la
                búsqueda: te pediremos confirmación antes de consultar de nuevo.
              </p>
              <ExpandDialog
                shortfall={shortfall}
                currentSectorIds={search.params.sectorIds}
                isRadiusSearch={isRadiusSearch}
                disabled={busy}
                onConfirm={(options) => void runner.expand(search.id, options)}
              />
            </div>
          )}

          {search.pendingDuplicates > 0 && (
            <p className="text-sm text-warning">
              {search.pendingDuplicates === 1
                ? "Hay 1 posible duplicado dudoso sin revisar."
                : `Hay ${search.pendingDuplicates} posibles duplicados dudosos sin revisar.`}{" "}
              No se fusionan automáticamente: revísalos en el CRM.
            </p>
          )}

          <SearchProgress
            state={runner.state}
            onCancel={runner.cancel}
            onDismiss={() => {
              runner.reset();
              router.refresh();
            }}
            onRetry={() => void runner.expand(search.id, { radiusFactor: 1, extraSectorIds: [] })}
            onResume={(searchId, pending, found) => void runner.resume(searchId, pending, found)}
            onViewResults={() => {
              runner.reset();
              router.refresh();
            }}
          />
        </section>

        <ResultsCharts rows={complete} />

        <FilterBar filters={filters} onChange={setFilters} total={complete.length} shown={visible.length} />
        {saveError && <p className="text-sm text-destructive">{saveError}</p>}

        {/* Desktop: list and map side by side. Mobile: tabs. Selection and hover are shared by all views. */}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Tabs defaultValue="table" className="min-w-0">
            <TabsList>
              <TabsTrigger value="table">
                <Table2 />
                Tabla
              </TabsTrigger>
              <TabsTrigger value="cards">
                <LayoutGrid />
                Tarjetas
              </TabsTrigger>
              <TabsTrigger value="map" className="xl:hidden">
                <MapIcon />
                Mapa
              </TabsTrigger>
            </TabsList>
            <TabsContent value="table">
              <ResultsTable />
            </TabsContent>
            <TabsContent value="cards">
              <ResultsCards />
            </TabsContent>
            {!wide && (
              <TabsContent value="map" className="h-[60dvh]">
                <ResultsMap />
              </TabsContent>
            )}
          </Tabs>
          {wide && (
            <div className="sticky top-8 h-[calc(100dvh-8rem)] pt-12">
              <ResultsMap />
            </div>
          )}
        </div>

        <IncompleteSection rows={incomplete} />
      </div>
    </ResultsContext>
  );
}
