"use client";

import { ColumnChart, HorizontalBars, type Datum } from "@/components/results/results-charts";

export function DashboardCharts({
  bySearch,
  bySector,
  byCity,
  byScore,
}: {
  bySearch: Datum[];
  bySector: Datum[];
  byCity: Datum[];
  byScore: Datum[];
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ColumnChart title="Prospectos encontrados por búsqueda (últimas 10)" data={bySearch} />
      <ColumnChart title="Por puntuación" data={byScore} />
      <HorizontalBars title="Por sector" data={bySector} />
      <HorizontalBars title="Por zona" data={byCity} />
    </div>
  );
}
