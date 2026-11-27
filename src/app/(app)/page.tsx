import { Bookmark, Building2, Handshake, PhoneCall } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ComingSoon } from "@/components/layout/coming-soon";
import { PageHeader } from "@/components/layout/page-header";
import { createClient } from "@/lib/supabase/server";

async function getKpis() {
  const supabase = await createClient();
  // RLS limits every count to the companies the current user can see.
  const base = () => supabase.from("companies").select("id", { count: "exact", head: true }).is("merged_into", null);
  const [found, saved, contacted, clients] = await Promise.all([
    base(),
    base().eq("is_saved", true),
    base().in("stage", ["contacted", "interested", "client"]),
    base().eq("stage", "client"),
  ]);
  return {
    found: found.count ?? 0,
    saved: saved.count ?? 0,
    contacted: contacted.count ?? 0,
    clients: clients.count ?? 0,
  };
}

export default async function DashboardPage() {
  const kpis = await getKpis();
  const cards = [
    { label: "Prospectos encontrados", value: kpis.found, icon: Building2 },
    { label: "Guardados", value: kpis.saved, icon: Bookmark },
    { label: "Contactados", value: kpis.contacted, icon: PhoneCall },
    { label: "Clientes convertidos", value: kpis.clients, icon: Handshake },
  ];

  return (
    <>
      <PageHeader title="Dashboard" description="Resumen de tu actividad comercial." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon }) => (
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
      <div className="mt-6">
        <ComingSoon
          phase={3}
          items={["Tendencias por búsqueda", "Distribución por sector y zona", "Distribución por puntuación"]}
        />
      </div>
    </>
  );
}
