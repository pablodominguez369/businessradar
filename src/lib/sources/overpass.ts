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
    // A bounding box uses Overpass' spatial index and answers much faster than (around:...).
    // The server later drops the elements in the corners, outside the radius (see withinRadius).
    const [south, north, west, east] = radiusToBbox(area.lat, area.lng, area.radiusKm);
    scope = `(${south.toFixed(6)},${west.toFixed(6)},${north.toFixed(6)},${east.toFixed(6)})`;
  } else if (area.kind === "area") {
    header = `area(id:${area.areaId})->.searchArea;\n`;
    scope = "(area.searchArea)";
  } else {
    const [south, north, west, east] = area.bbox;
    scope = `(${south},${west},${north},${east})`;
  }

  const body = filters.map((filter) => selector(filter, scope)).join("\n  ");
  // No "qt" ordering: with a limit it returns one corner of the area first. Elements come in id order
  // and the server ranks them by score before keeping the requested amount.
  return `[out:json][timeout:60];\n${header}(\n  ${body}\n);\nout tags center ${Math.max(1, Math.min(limit, 1500))};`;
}

const KM_PER_DEGREE_LAT = 111.32;

/** [south, north, west, east] of the square that contains the circle. */
export function radiusToBbox(lat: number, lng: number, radiusKm: number): [number, number, number, number] {
  const dLat = radiusKm / KM_PER_DEGREE_LAT;
  const dLng = radiusKm / (KM_PER_DEGREE_LAT * Math.max(0.01, Math.cos((lat * Math.PI) / 180)));
  return [lat - dLat, lat + dLat, lng - dLng, lng + dLng];
}

/** Haversine distance check, used to trim the bounding-box results back to the circle. */
export function withinRadius(center: { lat: number; lng: number; radiusKm: number }, lat: number, lng: number) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat - center.lat);
  const dLng = toRad(lng - center.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(center.lat)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) <= center.radiusKm;
}
