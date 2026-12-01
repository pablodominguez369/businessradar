import "server-only";

import { fetchWithTimeout } from "./http";
import { SourceError } from "./errors";

export type ResolvedZone = {
  displayName: string;
  lat: number;
  lng: number;
  /** [south, north, west, east] */
  boundingBox: [number, number, number, number];
  /** Outline of the place (simplified) when it is an area such as a municipality */
  polygon: PolygonGeometry | null;
};

export type PolygonGeometry =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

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
  // Outline of municipalities and other areas, simplified to keep the response small.
  url.searchParams.set("polygon_geojson", "1");
  url.searchParams.set("polygon_threshold", "0.0005");

  const response = await fetchWithTimeout("osm_nominatim", url.toString(), { timeoutMs: 15_000 });
  if (!response.ok) {
    throw new SourceError("osm_nominatim", "bad_response", `HTTP ${response.status}`);
  }

  const results = (await response.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
    boundingbox: [string, string, string, string];
    geojson?: { type: string; coordinates: unknown };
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
    polygon:
      first.geojson && (first.geojson.type === "Polygon" || first.geojson.type === "MultiPolygon")
        ? (first.geojson as PolygonGeometry)
        : null,
  };
}
