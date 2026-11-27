import "server-only";

import { fetchWithTimeout } from "./http";
import { SourceError } from "./errors";

export type ResolvedZone = {
  displayName: string;
  lat: number;
  lng: number;
  /** [south, north, west, east] */
  boundingBox: [number, number, number, number];
  /** Overpass area id when the place is an OSM relation (administrative boundary) */
  overpassAreaId: number | null;
};

const ENDPOINT = "https://nominatim.openstreetmap.org/search";
let lastCallAt = 0;

/** Geocodes a place in Spain. Respects the 1 request/second policy within this server instance. */
export async function geocodeZone(query: string): Promise<ResolvedZone> {
  const wait = lastCallAt + 1100 - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastCallAt = Date.now();

  const url = new URL(ENDPOINT);
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "es");
  url.searchParams.set("accept-language", "es");

  const response = await fetchWithTimeout("osm_nominatim", url.toString(), { timeoutMs: 15_000 });
  if (!response.ok) {
    throw new SourceError("osm_nominatim", "bad_response", `HTTP ${response.status}`);
  }

  const results = (await response.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
    boundingbox: [string, string, string, string];
    osm_type: "node" | "way" | "relation";
    osm_id: number;
  }>;

  const first = results[0];
  if (!first) {
    throw new SourceError("osm_nominatim", "not_found", `"${query}"`);
  }

  return {
    displayName: first.display_name,
    lat: Number(first.lat),
    lng: Number(first.lon),
    boundingBox: first.boundingbox.map(Number) as [number, number, number, number],
    // Overpass derives area ids from relations: 3600000000 + relation id
    overpassAreaId: first.osm_type === "relation" ? 3_600_000_000 + first.osm_id : null,
  };
}
