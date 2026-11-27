import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { ResultsView, type SearchSummary } from "@/components/results/results-view";
import { SearchPicker } from "@/components/results/search-picker";
import { requireUser } from "@/lib/auth";
import { SECTOR_BY_ID } from "@/lib/domain/sectors";
import { ZONE_PRESETS } from "@/lib/domain/zones";
import { toResultRow } from "@/lib/search/results";
import type { SearchRequest } from "@/lib/search/schema";
import type { SourceId } from "@/lib/sources/catalog";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Resultados" };

function shortLabel(params: SearchRequest, createdAt: string) {
  const zone = ZONE_PRESETS.find((preset) => preset.id === params.zone.presetId)?.label ?? params.zone.place ?? "Zona";
  const sectors = params.sectorIds.map((id) => SECTOR_BY_ID[id]?.label.split(" (")[0] ?? id).join(", ");
  const date = new Date(createdAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short" });
  return `${date} · ${zone} · ${sectors}`;
}

export default async function ResultadosPage({ searchParams }: PageProps<"/resultados">) {
  const user = await requireUser();
  const params = await searchParams;
  const supabase = await createClient();

  const { data: searches } = await supabase
    .from("searches")
    .select("id, created_at, params, status, stop_reason, target_count, usage")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (!searches || searches.length === 0) {
    return (
      <>
        <PageHeader title="Resultados" />
        <div className="grid place-items-center gap-3 rounded-xl border border-dashed p-12 text-center">
          <p className="text-muted-foreground">Todavía no has hecho ninguna búsqueda.</p>
          <Button asChild>
            <Link href="/buscar">
              <Search />
              Nueva búsqueda
            </Link>
          </Button>
        </div>
      </>
    );
  }

  const requestedId = typeof params.search === "string" ? params.search : undefined;
  const current = searches.find((search) => search.id === requestedId) ?? searches[0];

  const { data: resultRows } = await supabase
    .from("search_results")
    .select("was_saved, was_contacted, companies!inner(*)")
    .eq("search_id", current.id)
    .is("companies.merged_into", null);

  const rows = (resultRows ?? []).map((row) => toResultRow(row.companies, row));
  const companyIds = rows.map((row) => row.id);

  let pendingDuplicates = 0;
  if (companyIds.length) {
    const { count } = await supabase
      .from("duplicate_candidates")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending")
      .in("company_b", companyIds);
    pendingDuplicates = count ?? 0;
  }

  const summary: SearchSummary = {
    id: current.id,
    createdAt: current.created_at,
    status: current.status,
    stopReason: current.stop_reason,
    params: current.params as unknown as SearchRequest,
    targetCount: current.target_count,
    usage: (current.usage ?? {}) as Partial<Record<SourceId, number>>,
    pendingDuplicates,
  };

  return (
    <>
      <PageHeader
        title="Resultados"
        description="Ordenados por puntuación de oportunidad, de mayor a menor."
        actions={
          <>
            <SearchPicker
              currentId={current.id}
              options={searches.map((search) => ({
                id: search.id,
                label: shortLabel(search.params as unknown as SearchRequest, search.created_at),
              }))}
            />
            <Button asChild variant="outline">
              <Link href="/buscar">
                <Search />
                Nueva búsqueda
              </Link>
            </Button>
          </>
        }
      />
      <ResultsView key={current.id} search={summary} rows={rows} />
    </>
  );
}
