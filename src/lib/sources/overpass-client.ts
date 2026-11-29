/**
 * Runs the Overpass query from the user's browser.
 *
 * The public Overpass instances do not answer requests coming from Vercel's serverless
 * functions (cloud IP ranges), so the server builds the query and the browser sends it.
 * Overpass allows cross-origin requests, and a form-encoded POST needs no CORS preflight.
 */

import type { OsmElement } from "./overpass";

// Public instances listed on https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances.
// Tried in order: if one is unreachable or saturated, the next one is used.
export const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const PER_ENDPOINT_MS = 70_000;

export type OverpassClientResult = { ok: true; elements: OsmElement[] } | { ok: false; reason: string };

export async function runOverpassInBrowser(query: string): Promise<OverpassClientResult> {
  const attempts: string[] = [];
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const host = new URL(endpoint).host;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(PER_ENDPOINT_MS),
      });
      if (!response.ok) {
        attempts.push(`${host}: HTTP ${response.status}`);
        continue;
      }
      const json = (await response.json()) as { elements?: OsmElement[]; remark?: string };
      if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) {
        attempts.push(`${host}: la consulta es demasiado grande; reduce la zona o el radio`);
        continue;
      }
      return { ok: true, elements: json.elements ?? [] };
    } catch (error) {
      const timedOut = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
      attempts.push(`${host}: ${timedOut ? `sin respuesta en ${PER_ENDPOINT_MS / 1000} s` : "no se pudo conectar"}`);
    }
  }
  return { ok: false, reason: `Ninguna instancia de Overpass respondió. ${attempts.join(" · ")}` };
}
