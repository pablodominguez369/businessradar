import "server-only";

import type { SourceId } from "./catalog";
import { SourceError } from "./errors";

export function userAgent() {
  const contact = process.env.OSM_CONTACT_EMAIL;
  return `BusinessRadar/0.1 (+prospecting tool${contact ? `; ${contact}` : ""})`;
}

export async function fetchWithTimeout(
  source: SourceId,
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const { timeoutMs = 20_000, ...rest } = init;
  try {
    const response = await fetch(url, {
      ...rest,
      headers: { "User-Agent": userAgent(), ...(rest.headers ?? {}) },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (response.status === 429) {
      throw new SourceError(source, "rate_limited", "demasiadas peticiones (HTTP 429)");
    }
    if (response.status === 504 || response.status === 503) {
      throw new SourceError(source, "unavailable", `servicio saturado (HTTP ${response.status})`);
    }
    return response;
  } catch (error) {
    if (error instanceof SourceError) throw error;
    if (error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new SourceError(source, "timeout", `sin respuesta en ${Math.round(timeoutMs / 1000)} s`);
    }
    throw new SourceError(source, "unavailable", describeNetworkError(error));
  }
}

/** Node's fetch hides the real reason ("fetch failed") in error.cause; surface its code for diagnosis. */
function describeNetworkError(error: unknown) {
  if (!(error instanceof Error)) return "error de red";
  const cause = (error as Error & { cause?: { code?: string; message?: string } }).cause;
  const detail = cause?.code ?? cause?.message;
  return detail ? `${error.message} (${detail})` : error.message;
}
