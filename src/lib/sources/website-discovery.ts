import "server-only";

import type { WebsiteFetchResult } from "./website-analysis";
import { fetchWebsite } from "./website-check";
import { domainCandidates, pageMatchesBusiness } from "./website-matching";

export type DiscoveryResult =
  | { found: true; url: string; fetched: Extract<WebsiteFetchResult, { ok: true }>; tried: string[] }
  | { found: false; tried: string[] };

async function fetchHost(host: string): Promise<WebsiteFetchResult> {
  const secure = await fetchWebsite(`https://${host}/`);
  if (secure.ok || /no existe|no resuelve/.test(secure.detail)) return secure;
  // Some small business sites still have no valid certificate.
  return fetchWebsite(`http://${host}/`);
}

/**
 * Looks for the official website of a business that has none in OpenStreetMap by trying the
 * domains built from its name (.es/.com). A domain only counts when its homepage mentions the
 * business name and its town or phone, so parked domains and namesakes elsewhere are rejected.
 */
export async function discoverWebsite(business: {
  name: string;
  phone: string | null;
  locationHints: string[];
}): Promise<DiscoveryResult> {
  const hosts = domainCandidates(business.name);
  if (hosts.length === 0) return { found: false, tried: [] };

  const results = await Promise.all(hosts.map((host) => fetchHost(host)));
  for (const result of results) {
    if (result.ok && pageMatchesBusiness(result.html, business)) {
      return { found: true, url: result.finalUrl, fetched: result, tried: hosts };
    }
  }
  return { found: false, tried: hosts };
}
