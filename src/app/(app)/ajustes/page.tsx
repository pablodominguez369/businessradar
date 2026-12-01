import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { AiForm, ExportPanel, PrivacyPanel, SourcesForm, UsersPanel, WeightsForm, type UserRow } from "@/components/settings/settings-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { normalizeAiConfig } from "@/lib/ai/ollama";
import { requireUser } from "@/lib/auth";
import type { SourceInfo } from "@/lib/search/client-types";
import { searchLabel } from "@/lib/search/labels";
import { getTodayUsage, loadSettings } from "@/lib/search/pipeline";
import type { SearchRequest } from "@/lib/search/schema";
import { SOURCES, SOURCE_IDS } from "@/lib/sources/catalog";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ajustes" };

const FREE_PLAN_LIMITS = [
  { service: "Supabase Free", limit: "500 MB de base de datos, 50.000 usuarios activos/mes; el proyecto se pausa tras 7 días sin actividad." },
  { service: "Email de Supabase", limit: "Servidor SMTP integrado con muy pocos envíos por hora: configura un SMTP propio para invitar a varios colaboradores." },
  { service: "Vercel Hobby", limit: "Solo uso personal y no comercial; funciones con tiempo máximo limitado. Para uso comercial hace falta el plan Pro." },
  { service: "Nominatim (OSM)", limit: "1 petición por segundo como máximo y sin uso masivo." },
  { service: "Gemini (plan gratuito)", limit: "Límites por minuto y por día según tu clave (consúltalos en Google AI Studio). Google puede usar lo enviado para mejorar sus productos: solo se mandan datos públicos del negocio." },
  { service: "Base local OSM", limit: "Importación mensual en GitHub Actions (gratis en repositorios con minutos incluidos). Ocupa decenas de MB de los 500 MB de Supabase." },
  { service: "Teselas del mapa (OSM)", limit: "Uso ligero con atribución; para mucho tráfico hay que usar un proveedor de teselas propio." },
];

export default async function AjustesPage() {
  const user = await requireUser();
  const isAdmin = user.profile.role === "admin";
  const supabase = await createClient();
  // Global settings and usage counters are read server-side; writes go through server actions that check the role.
  const admin = createAdminClient();

  const [settings, usage, aiRow, lists, searches, profiles] = await Promise.all([
    loadSettings(admin),
    getTodayUsage(admin),
    supabase.from("app_settings").select("ai").eq("id", 1).single(),
    supabase.from("lists").select("id, name").order("name"),
    supabase.from("searches").select("id, params, created_at").order("created_at", { ascending: false }).limit(30),
    isAdmin
      ? supabase.from("profiles").select("id, email, full_name, role, activated_at").order("created_at")
      : Promise.resolve({ data: [] as Array<{ id: string; email: string; full_name: string | null; role: "admin" | "collaborator"; activated_at: string | null }> }),
  ]);

  const sources: SourceInfo[] = SOURCE_IDS.map((id) => ({
    id,
    ...SOURCES[id],
    enabled: settings.sources[id].enabled,
    usedToday: usage[id] ?? 0,
  }));

  const users: UserRow[] = (profiles.data ?? []).map((profile) => ({
    id: profile.id,
    email: profile.email,
    name: profile.full_name,
    role: profile.role,
    activated: Boolean(profile.activated_at),
  }));

  return (
    <>
      <PageHeader title="Ajustes" description="Fuentes, puntuación, usuarios, exportación y copia de seguridad." />
      {!isAdmin && (
        <p className="mb-4 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          Solo un administrador puede cambiar las fuentes, los pesos y la IA local. Puedes consultarlos y exportar tus datos.
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <SourcesForm sources={sources} isAdmin={isAdmin} />
        <WeightsForm weights={settings.weights} isAdmin={isAdmin} />
        <AiForm config={normalizeAiConfig(aiRow.data?.ai)} isAdmin={isAdmin} />
        <ExportPanel
          lists={lists.data ?? []}
          searches={(searches.data ?? []).map((search) => ({
            id: search.id,
            label: searchLabel(search.params as unknown as SearchRequest, search.created_at),
          }))}
        />
        {isAdmin && (
          <div className="xl:col-span-2">
            <UsersPanel users={users} currentUserId={user.id} />
          </div>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Límites de los planes gratuitos</CardTitle>
            <CardDescription>Comprueba las condiciones vigentes en la web de cada servicio: pueden cambiar.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              {FREE_PLAN_LIMITS.map((item) => (
                <div key={item.service}>
                  <dt className="font-medium">{item.service}</dt>
                  <dd className="text-muted-foreground">{item.limit}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <PrivacyPanel />
      </div>
    </>
  );
}
