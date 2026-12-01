/**
 * Catalog of data sources. Shared by client (settings, pre-search estimate) and server.
 * Only free sources whose terms allow automated, low-volume queries are included.
 * Google Maps / Places is intentionally excluded: it requires billing and forbids scraping.
 */
export const SOURCES = {
  osm_nominatim: {
    label: "OpenStreetMap · Nominatim (geocodificación)",
    description: "Convierte la zona elegida en coordenadas o en un área administrativa.",
    limits: "Máximo 1 petición por segundo. Prohibido el uso masivo.",
    policyUrl: "https://operations.osmfoundation.org/policies/nominatim/",
    dailySoftLimit: 500,
    required: true,
  },
  osm_overpass: {
    label: "OpenStreetMap · base local de negocios",
    description:
      "Copia en Supabase de los negocios de OSM en Andalucía (nombre, ubicación, teléfono, email, web y redes cuando existen). Se actualiza cada mes desde Geofabrik.",
    limits: "Sin límites externos: se consulta tu propia base de datos. Los datos tienen hasta un mes de antigüedad.",
    policyUrl: "https://www.openstreetmap.org/copyright",
    dailySoftLimit: 1000,
    required: true,
  },
  website_check: {
    label: "Web oficial de cada empresa",
    description: "Visita solo la portada de la web publicada por la empresa para detectar HTTPS, adaptación a móvil y antigüedad.",
    limits: "1 petición por empresa con web, en lotes pequeños y con tiempo máximo de 8 s.",
    policyUrl: null,
    dailySoftLimit: 2000,
    required: false,
  },
} as const;

export type SourceId = keyof typeof SOURCES;
export const SOURCE_IDS = Object.keys(SOURCES) as SourceId[];

export type SourcesConfig = Record<SourceId, { enabled: boolean }>;

export function normalizeSourcesConfig(raw: unknown): SourcesConfig {
  const value = (raw ?? {}) as Partial<Record<string, { enabled?: boolean }>>;
  return Object.fromEntries(
    SOURCE_IDS.map((id) => [id, { enabled: value[id]?.enabled ?? true }]),
  ) as SourcesConfig;
}

/** Requests a search is expected to consume per source, shown before searching. */
export function estimateUsage(targetCount: number, sources: SourceId[]) {
  const estimate: Partial<Record<SourceId, number>> = {};
  if (sources.includes("osm_nominatim")) estimate.osm_nominatim = 1;
  if (sources.includes("osm_overpass")) estimate.osm_overpass = 1;
  // Roughly half of OSM businesses publish a website; never more than the target.
  if (sources.includes("website_check")) estimate.website_check = Math.ceil(targetCount * 0.5);
  return estimate;
}
