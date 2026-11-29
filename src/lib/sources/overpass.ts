import "server-only";

import type { OsmTagFilter } from "@/lib/domain/sectors";
import type { ResolvedZone } from "./nominatim";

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
  return `[out:json][timeout:60];\n${header}(\n  ${body}\n);\nout tags center qt ${Math.max(1, Math.min(limit, 1500))};`;
}
