import "server-only";

import type { OsmTagFilter } from "@/lib/domain/sectors";
import { fetchWithTimeout } from "./http";
import { SourceError } from "./errors";
import type { ResolvedZone } from "./nominatim";

const ENDPOINT = "https://overpass-api.de/api/interpreter";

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
  return `[out:json][timeout:50];\n${header}(\n  ${body}\n);\nout tags center qt ${Math.max(1, Math.min(limit, 1500))};`;
}

/** Fetches named businesses matching the sector filters inside the area. */
export async function queryBusinesses(filters: OsmTagFilter[], area: OverpassArea, limit: number) {
  const query = buildOverpassQuery(filters, area, limit);
  const response = await fetchWithTimeout("osm_overpass", ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ data: query }).toString(),
    timeoutMs: 55_000,
  });

  if (!response.ok) {
    throw new SourceError("osm_overpass", "bad_response", `HTTP ${response.status}`);
  }

  const json = (await response.json()) as { elements?: OsmElement[]; remark?: string };
  if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) {
    throw new SourceError("osm_overpass", "timeout", "la consulta es demasiado grande; reduce la zona o el radio");
  }
  return json.elements ?? [];
}
