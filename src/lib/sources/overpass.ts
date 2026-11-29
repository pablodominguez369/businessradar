import "server-only";

import type { OsmTagFilter } from "@/lib/domain/sectors";
import { fetchWithTimeout } from "./http";
import { SourceError } from "./errors";
import type { ResolvedZone } from "./nominatim";

// Public instances listed on https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances.
// They are tried in order: if one is unreachable or saturated, the next one is used.
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

// Total time budget for Overpass inside a 60 s serverless function (geocoding runs before it).
const TOTAL_BUDGET_MS = 42_000;
const PER_ENDPOINT_MS = 25_000;

export type OsmElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export type OverpassArea =
  | { kind: "radius"; lat: number; lng: number; radiusKm: number }
  | { kind: "area"; areaId: number }
  | { kind: "bbox"; bbox: ResolvedZone["boundingBox"] };

function escapeRegexValue(value: string) {
  return value.replace(/[^a-z0-9_]/gi, "");
}

function selector(filter: OsmTagFilter, scope: string) {
  const key = escapeRegexValue(filter.key);
  const valuePart =
    filter.values && filter.values.length > 0
      ? `["${key}"~"^(${filter.values.map(escapeRegexValue).join("|")})$"]`
      : `["${key}"]`;
  return `nwr${valuePart}["name"]${scope};`;
}

export function buildOverpassQuery(filters: OsmTagFilter[], area: OverpassArea, limit: number) {
  let header = "";
  let scope = "";
  if (area.kind === "radius") {
    scope = `(around:${Math.round(area.radiusKm * 1000)},${area.lat.toFixed(6)},${area.lng.toFixed(6)})`;
  } else if (area.kind === "area") {
    header = `area(id:${area.areaId})->.searchArea;\n`;
    scope = "(area.searchArea)";
  } else {
    const [south, north, west, east] = area.bbox;
    scope = `(${south},${west},${north},${east})`;
  }

  const body = filters.map((filter) => selector(filter, scope)).join("\n  ");
  return `[out:json][timeout:25];\n${header}(\n  ${body}\n);\nout tags center qt ${Math.max(1, Math.min(limit, 1500))};`;
}

/** Fetches named businesses matching the sector filters inside the area. */
export async function queryBusinesses(filters: OsmTagFilter[], area: OverpassArea, limit: number) {
  const query = buildOverpassQuery(filters, area, limit);
  const body = new URLSearchParams({ data: query }).toString();
  const startedAt = Date.now();
  let lastError: SourceError | null = null;
  const attempts: string[] = [];
  let response: Response | null = null;

  for (const endpoint of ENDPOINTS) {
    const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < 5_000) break;
    try {
      const candidate = await fetchWithTimeout("osm_overpass", endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        timeoutMs: Math.min(PER_ENDPOINT_MS, remaining),
      });
      if (candidate.ok) {
        response = candidate;
        break;
      }
      lastError = new SourceError("osm_overpass", "bad_response", `HTTP ${candidate.status}`);
      attempts.push(`${new URL(endpoint).host}: HTTP ${candidate.status}`);
    } catch (error) {
      if (!(error instanceof SourceError)) throw error;
      lastError = error;
      attempts.push(`${new URL(endpoint).host}: ${error.message}`);
    }
  }

  if (!response) {
    const detail = attempts.length ? attempts.join(" · ") : "sin tiempo para consultar ninguna instancia";
    throw new SourceError("osm_overpass", lastError?.code ?? "timeout", detail);
  }

  const json = (await response.json()) as { elements?: OsmElement[]; remark?: string };
  if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) {
    throw new SourceError("osm_overpass", "timeout", "la consulta es demasiado grande; reduce la zona o el radio");
  }
  return json.elements ?? [];
}
