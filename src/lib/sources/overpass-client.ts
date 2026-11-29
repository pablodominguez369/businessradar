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
// The main instance is the most reliable, so it gets the longest wait; the others are quick fallbacks.
export const OVERPASS_ENDPOINTS = [
  { url: "https://overpass-api.de/api/interpreter", timeoutMs: 35_000 },
  { url: "https://overpass.private.coffee/api/interpreter", timeoutMs: 20_000 },
  { url: "https://overpass.kumi.systems/api/interpreter", timeoutMs: 20_000 },
];
// Overpass asks clients to retry with exponential backoff when it is at capacity (HTTP 502/504/429).
const BACKOFF_MS = [5_000, 15_000];

export type OverpassClientResult = { ok: true; elements: OsmElement[] } | { ok: false; reason: string };

export async function runOverpassInBrowser(query: string): Promise<OverpassClientResult> {
  let last: OverpassClientResult = { ok: false, reason: "" };
  for (let round = 0; round <= BACKOFF_MS.length; round++) {
    if (round > 0) await new Promise((resolve) => setTimeout(resolve, BACKOFF_MS[round - 1]));
    last = await tryAllEndpoints(query);
    if (last.ok) return last;
  }
  return last;
}

async function tryAllEndpoints(query: string): Promise<OverpassClientResult> {
  const attempts: string[] = [];
  for (const { url: endpoint, timeoutMs } of OVERPASS_ENDPOINTS) {
    const host = new URL(endpoint).host;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(timeoutMs),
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
      attempts.push(`${host}: ${timedOut ? `sin respuesta en ${timeoutMs / 1000} s` : "rechazó la petición (suele ser saturación o límite de peticiones por IP)"}`);
    }
  }
  return { ok: false, reason: `Ninguna instancia de Overpass respondió. ${attempts.join(" · ")}` };
}
