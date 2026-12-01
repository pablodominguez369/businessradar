import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { SearchForm } from "@/components/search/search-form";
import { requireUser } from "@/lib/auth";
import type { SourceInfo } from "@/lib/search/client-types";
import { getTodayUsage, loadSettings } from "@/lib/search/pipeline";
import { SOURCES, SOURCE_IDS } from "@/lib/sources/catalog";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Buscar" };

export default async function BuscarPage() {
  await requireUser();
  // Settings and usage counters are global; read them server-side (the user is already authenticated).
  const admin = createAdminClient();
  const [settings, usage] = await Promise.all([loadSettings(admin), getTodayUsage(admin)]);
  const sources: SourceInfo[] = SOURCE_IDS.map((id) => ({
    id,
    ...SOURCES[id],
    enabled: settings.sources[id].enabled,
    usedToday: usage[id] ?? 0,
  }));

  return (
    <>
      <PageHeader title="Buscar" description="Búsqueda manual de prospectos. Nunca se ejecutan búsquedas automáticas." />
      <SearchForm sources={sources} />
    </>
  );
}
