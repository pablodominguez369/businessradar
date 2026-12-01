import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import { userAgent } from "./http";
import type { WebsiteFetchResult } from "./website-analysis";

const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 8_000;

function isPrivateAddress(address: string) {
  if (isIP(address) === 6) {
    const lower = address.toLowerCase();
    return lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80") || lower.startsWith("::ffff:");
  }
  const [a, b] = address.split(".").map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/**
 * SSRF guard: URLs come from public data (OSM), so they could point to internal addresses.
 * Only http(s) on default ports to public IPs is allowed.
 */
async function assertPublicUrl(url: URL) {
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("protocolo no permitido");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("puerto no permitido");
  if (url.username || url.password) throw new Error("credenciales en la URL");
  const addresses = isIP(url.hostname) ? [{ address: url.hostname }] : await lookup(url.hostname, { all: true });
  if (addresses.length === 0 || addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new Error("dirección privada");
  }
}

async function readLimited(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (received < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
  }
  await reader.cancel().catch(() => undefined);
  const buffer = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk.subarray(0, Math.min(chunk.byteLength, received - offset)), offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
}

/** Downloads only the homepage of a company's own website (one request, redirects followed manually). */
export async function fetchWebsite(rawUrl: string): Promise<WebsiteFetchResult> {
  let current: URL;
  try {
    current = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "unreachable", detail: "URL no válida" };
  }

  const deadline = AbortSignal.timeout(TIMEOUT_MS);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    try {
      await assertPublicUrl(current);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "URL bloqueada";
      // DNS failures mean the domain does not resolve: that is a real "unreachable" signal.
      if (/ENOTFOUND|EAI_AGAIN|ENODATA/.test(String((error as { code?: string }).code ?? detail))) {
        return { ok: false, reason: "unreachable", detail: "el dominio no existe o no resuelve" };
      }
      return { ok: false, reason: "blocked", detail };
    }

    let response: Response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        signal: deadline,
        cache: "no-store",
        headers: {
          "User-Agent": userAgent(),
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "es-ES,es;q=0.9",
        },
      });
    } catch (error) {
      if (deadline.aborted) return { ok: false, reason: "timeout", detail: `no respondió en ${TIMEOUT_MS / 1000} s` };
      return { ok: false, reason: "unreachable", detail: error instanceof Error ? error.message : "error de conexión" };
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { ok: false, reason: "http_error", status: response.status, detail: "redirección sin destino" };
      current = new URL(location, current);
      continue;
    }

    if (response.status >= 400) {
      return { ok: false, reason: "http_error", status: response.status, detail: `HTTP ${response.status}` };
    }

    const html = await readLimited(response);
    return {
      ok: true,
      finalUrl: current.toString(),
      status: response.status,
      html,
      lastModified: response.headers.get("last-modified"),
    };
  }

  return { ok: false, reason: "http_error", detail: "demasiadas redirecciones" };
}

const IMAGE_TYPES = /^image\/(png|jpeg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon)$/;

/** Downloads a public image (logo or photo of the business) with the same SSRF guard. */
export async function fetchPublicImage(
  rawUrl: string,
  maxBytes = 3_000_000,
): Promise<{ ok: true; mimeType: string; bytes: Uint8Array; finalUrl: string } | { ok: false; detail: string }> {
  let current: URL;
  try {
    current = new URL(rawUrl);
  } catch {
    return { ok: false, detail: "URL no válida" };
  }
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    try {
      await assertPublicUrl(current);
      const response = await fetch(current, {
        redirect: "manual",
        signal: deadline,
        cache: "no-store",
        headers: { "User-Agent": userAgent(), Accept: "image/*" },
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) return { ok: false, detail: "redirección sin destino" };
        current = new URL(location, current);
        continue;
      }
      if (!response.ok) return { ok: false, detail: `HTTP ${response.status}` };
      const mimeType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (!IMAGE_TYPES.test(mimeType)) return { ok: false, detail: `no es una imagen (${mimeType || "sin tipo"})` };
      const length = Number(response.headers.get("content-length") ?? 0);
      if (length > maxBytes) return { ok: false, detail: "imagen demasiado grande" };
      const buffer = new Uint8Array(await response.arrayBuffer());
      if (buffer.byteLength > maxBytes) return { ok: false, detail: "imagen demasiado grande" };
      return { ok: true, mimeType, bytes: buffer, finalUrl: current.toString() };
    } catch (error) {
      return { ok: false, detail: error instanceof Error ? error.message : "error de conexión" };
    }
  }
  return { ok: false, detail: "demasiadas redirecciones" };
}
