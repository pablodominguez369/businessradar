import "server-only";

import type { OsmTagFilter } from "@/lib/domain/sectors";
import type { createAdminClient } from "@/lib/supabase/admin";
import { SourceError } from "./errors";
import type { PolygonGeometry } from "./nominatim";

/** An OpenStreetMap element, as stored in public.osm_pois (see scripts/import-osm-pois.mjs). */
export type OsmElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export type SearchArea =
  | { kind: "radius"; lat: number; lng: number; radiusKm: number }
  | { kind: "polygon"; bbox: Bbox; polygon: PolygonGeometry }
  | { kind: "bbox"; bbox: Bbox };

/** [south, north, west, east] */
export type Bbox = [number, number, number, number];

const CATEGORY_COLUMNS = ["amenity", "shop", "tourism", "office", "healthcare", "leisure", "craft"] as const;
const PAGE_SIZE = 1000;
/** Upper bound of candidates read per search: they are ranked by score and only the best are kept. */
export const MAX_CANDIDATES = 6000;

const KM_PER_DEGREE_LAT = 111.32;

export function radiusToBbox(lat: number, lng: number, radiusKm: number): Bbox {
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

/** Ray casting on GeoJSON rings ([lng, lat] pairs). Holes are honored (even-odd rule). */
function inRings(rings: number[][][], lat: number, lng: number) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

export function withinPolygon(polygon: PolygonGeometry, lat: number, lng: number) {
  if (polygon.type === "Polygon") return inRings(polygon.coordinates, lat, lng);
  return polygon.coordinates.some((rings) => inRings(rings, lat, lng));
}

export function areaBbox(area: SearchArea): Bbox {
  return area.kind === "radius" ? radiusToBbox(area.lat, area.lng, area.radiusKm) : area.bbox;
}

export function withinArea(area: SearchArea, lat: number, lng: number) {
  if (area.kind === "radius") return withinRadius(area, lat, lng);
  if (area.kind === "polygon") return withinPolygon(area.polygon, lat, lng);
  const [south, north, west, east] = area.bbox;
  return lat >= south && lat <= north && lng >= west && lng <= east;
}

/**
 * PostgREST `or` filter for the sector tag filters, e.g. `amenity.in.(bar,cafe),shop.not.is.null`.
 * Keys and values come from the sector catalog; they are sanitized anyway.
 */
export function buildCategoryFilter(filters: OsmTagFilter[]) {
  const clean = (value: string) => value.replace(/[^a-z0-9_]/gi, "");
  const parts = filters
    .filter((filter) => (CATEGORY_COLUMNS as readonly string[]).includes(filter.key))
    .map((filter) =>
      filter.values && filter.values.length > 0
        ? `${filter.key}.in.(${filter.values.map(clean).filter(Boolean).join(",")})`
        : `${filter.key}.not.is.null`,
    );
  return [...new Set(parts)].join(",");
}

type Admin = ReturnType<typeof createAdminClient>;

/** Reads the businesses of the area from the local OSM table. */
export async function queryLocalPois(admin: Admin, filters: OsmTagFilter[], area: SearchArea): Promise<OsmElement[]> {
  const categoryFilter = buildCategoryFilter(filters);
  if (!categoryFilter) return [];
  const [south, north, west, east] = areaBbox(area);

  const elements: OsmElement[] = [];
  for (let from = 0; from < MAX_CANDIDATES; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("osm_pois")
      .select("osm_type, osm_id, lat, lng, tags")
      .gte("lat", south)
      .lte("lat", north)
      .gte("lng", west)
      .lte("lng", east)
      .or(categoryFilter)
      .order("osm_type")
      .order("osm_id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new SourceError("osm_overpass", "unavailable", error.message);

    for (const row of data ?? []) {
      if (!withinArea(area, row.lat, row.lng)) continue;
      elements.push({
        type: row.osm_type as OsmElement["type"],
        id: row.osm_id,
        lat: row.lat,
        lon: row.lng,
        tags: (row.tags ?? {}) as Record<string, string>,
      });
    }
    if (!data || data.length < PAGE_SIZE) break;
  }

  if (elements.length === 0) {
    const { count } = await admin.from("osm_pois").select("osm_id", { count: "exact", head: true });
    if (!count) {
      throw new SourceError(
        "osm_overpass",
        "unavailable",
        "la base de negocios todavía está vacía; lanza la importación mensual en GitHub Actions",
      );
    }
  }
  return elements;
}
