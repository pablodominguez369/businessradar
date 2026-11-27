import Link from "next/link";
import { BellRing, Bookmark, Building2, Handshake, PhoneCall } from "lucide-react";

import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import type { Datum } from "@/components/results/results-charts";
import { createClient } from "@/lib/supabase/server";

function topCounts(values: Array<string | null>, limit = 6): Datum[] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value ?? "Sin dato", (counts.get(value ?? "Sin dato") ?? 0) + 1);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, limit).map(([label, value]) => ({ label, value }));
  const rest = sorted.slice(limit).reduce((sum, [, value]) => sum + value, 0);
  return rest ? [...top, { label: "Otros", value: rest }] : top;
}

/** Reminders due before the end of the next 24 hours. */
function reminderHorizon() {
  return new Date(Date.now() + 24 * 3600 * 1000).toISOString();
}

export default async function DashboardPage() {
  const user = await requireUser();
  const supabase = await createClient();

  // RLS limits everything to what the current user can see.
  const [{ data: companies }, { data: searches }, { data: tasks }] = await Promise.all([
    supabase.from("companies").select("sector, city, score, stage, is_saved").is("merged_into", null).limit(10000),
    supabase.from("searches").select("created_at, found_count").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(10),
    supabase
      .from("tasks")
      .select("id, title, due_at, remind_at, companies(id, name)")
      .eq("done", false)
      .lte("remind_at", reminderHorizon())
      .order("remind_at")
      .limit(8),
  ]);

  const rows = companies ?? [];
  const kpis = [
    { label: "Prospectos encontrados", value: rows.length, icon: Building2 },
    { label: "Guardados", value: rows.filter((row) => row.is_saved).length, icon: Bookmark },
    { label: "Contactados", value: rows.filter((row) => ["contacted", "interested", "client"].includes(row.stage)).length, icon: PhoneCall },
    { label: "Clientes convertidos", value: rows.filter((row) => row.stage === "client").length, icon: Handshake },
  ];

  const bySearch = [...(searches ?? [])].reverse().map((search) => ({
    label: new Date(search.created_at).toLocaleDateString("es-ES", { day: "2-digit", month: "short" }),
    value: search.found_count,
  }));
  const byScore = ["0-19", "20-39", "40-59", "60-79", "80-100"].map((label, index) => ({
    label,
    value: rows.filter((row) => Math.min(4, Math.floor(row.score / 20)) === index).length,
  }));

  return (
    <>
      <PageHeader title="Dashboard" description="Resumen de tu actividad comercial." />
      <div className="grid gap-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map(({ label, value, icon: Icon }) => (
            <Card key={label} className="gap-3 py-5">
              <CardHeader className="flex flex-row items-center justify-between px-5">
                <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
                <Icon className="size-4 text-primary" />
              </CardHeader>
              <CardContent className="px-5">
                <p className="text-3xl font-semibold tabular-nums">{value.toLocaleString("es-ES")}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {(tasks ?? []).length > 0 && (
          <Card className="gap-3 py-4">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-sm">
                <BellRing className="size-4 text-primary" />
                Recordatorios de hoy
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1 px-5 text-sm">
              {(tasks ?? []).map((task) => (
                <p key={task.id}>
                  {task.title}
                  {task.companies && (
                    <Link href={`/prospectos/${task.companies.id}`} className="ml-2 text-primary hover:underline">
                      {task.companies.name}
                    </Link>
                  )}
                </p>
              ))}
              <Link href="/crm?tab=tareas" className="mt-1 text-xs text-muted-foreground hover:text-foreground">
                Ver todas las tareas
              </Link>
            </CardContent>
          </Card>
        )}

        {rows.length === 0 ? (
          <div className="grid place-items-center gap-2 rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
            Aún no hay prospectos.
            <Link href="/buscar" className="text-primary hover:underline">
              Haz tu primera búsqueda
            </Link>
          </div>
        ) : (
          <DashboardCharts
            bySearch={bySearch}
            byScore={byScore}
            bySector={topCounts(rows.map((row) => row.sector))}
            byCity={topCounts(rows.map((row) => row.city))}
          />
        )}
      </div>
    </>
  );
}
