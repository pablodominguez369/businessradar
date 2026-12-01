"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OPPORTUNITY_TYPES } from "@/lib/domain/signals";
import type { ResultRow } from "@/lib/search/results";

const BAR = "#8b5cf6";
const AXIS = "#9a97ab";

export type Datum = { label: string; value: number };

export function countBy(rows: ResultRow[], key: (row: ResultRow) => string | string[] | null, limit = 6): Datum[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const value = key(row);
    for (const label of Array.isArray(value) ? value : [value ?? "Sin dato"]) {
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, limit).map(([label, value]) => ({ label, value }));
  const rest = sorted.slice(limit).reduce((sum, [, value]) => sum + value, 0);
  return rest > 0 ? [...top, { label: "Otros", value: rest }] : top;
}

export function scoreBuckets(rows: ResultRow[]): Datum[] {
  const buckets = ["0-19", "20-39", "40-59", "60-79", "80-100"].map((label) => ({ label, value: 0 }));
  for (const row of rows) buckets[Math.min(4, Math.floor(row.score / 20))].value++;
  return buckets;
}

function ChartTooltip({ active, payload, unit = "prospectos" }: { active?: boolean; payload?: Array<{ payload: Datum }>; unit?: string }) {
  if (!active || !payload?.length) return null;
  const datum = payload[0].payload;
  return (
    <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md">
      <p className="font-medium">{datum.label}</p>
      <p className="text-muted-foreground">
        {datum.value} {unit}
      </p>
    </div>
  );
}

export function HorizontalBars({ title, data }: { title: string; data: Datum[] }) {
  return (
    <Card className="gap-2 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-2">
        {data.length === 0 ? (
          <p className="px-2 py-8 text-center text-xs text-muted-foreground">Sin datos</p>
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(120, data.length * 28)}>
            <BarChart data={data} layout="vertical" margin={{ left: 4, right: 16, top: 0, bottom: 0 }} barCategoryGap={2}>
              <XAxis type="number" hide allowDecimals={false} />
              <YAxis
                type="category"
                dataKey="label"
                width={120}
                tick={{ fill: AXIS, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: string) => (value.length > 18 ? `${value.slice(0, 17)}…` : value)}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(139,92,246,0.08)" }} />
              <Bar dataKey="value" fill={BAR} radius={[0, 4, 4, 0]} maxBarSize={16} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function ColumnChart({ title, data, unit = "prospectos" }: { title: string; data: Datum[]; unit?: string }) {
  return (
    <Card className="gap-2 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-2">
        <ResponsiveContainer width="100%" height={168}>
          <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }} barCategoryGap={2}>
            <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} width={28} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} />
            <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: "rgba(139,92,246,0.08)" }} />
            <Bar dataKey="value" fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

export function ResultsCharts({ rows }: { rows: ResultRow[] }) {
  const needLabels = OPPORTUNITY_TYPES as Record<string, string>;
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <HorizontalBars title="Por sector" data={countBy(rows, (row) => row.sector)} />
      <HorizontalBars title="Por ubicación" data={countBy(rows, (row) => row.city)} />
      <ColumnChart title="Por puntuación" data={scoreBuckets(rows)} />
      <HorizontalBars
        title="Por necesidad detectada"
        data={countBy(rows, (row) => [
          ...new Set(row.signals.filter((signal) => needLabels[signal.code]).map((signal) => needLabels[signal.code])),
        ])}
      />
    </div>
  );
}
