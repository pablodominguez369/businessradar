import { describeOsmCategory, type Sector } from "@/lib/domain/sectors";
import type { Signal } from "@/lib/domain/signals";
import type { OsmElement } from "./osm-pois";

/** A company as produced by the sources, before scoring and persistence. */
export type CompanyDraft = {
  name: string;
  sector: string | null;
  sectorId: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  lat: number | null;
  lng: number | null;
  website: string | null;
  socials: string[];
  phone: string | null;
  email: string | null;
  opened_at: string | null;
  rating: number | null;
  review_count: number | null;
  primary_source: string;
  source_ref: string;
  sources: Array<{ source: string; ref: string; checked_at: string; url?: string }>;
  signals: Signal[];
  unverified_fields: string[];
  possibly_inactive: boolean;
  traits: Sector["traits"];
};

function first(tags: Record<string, string>, ...keys: string[]) {
  for (const key of keys) {
    const value = tags[key]?.trim();
    if (value) return value.split(";")[0].trim();
  }
  return null;
}

export function normalizeWebsite(raw: string | null): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  const withProtocol = /^https?:\/\//i.test(value) ? value : `http://${value}`;
  try {
    const url = new URL(withProtocol);
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Social profiles are often tagged as websites in OSM: keep them apart. */
const SOCIAL_HOSTS = /(^|\.)(facebook|instagram|tiktok|twitter|x|linkedin|youtube)\.com$/i;

export function isSocialUrl(url: string) {
  try {
    return SOCIAL_HOSTS.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Best-effort sector match for an element when the search included several sectors. */
function matchSector(tags: Record<string, string>, sectors: Sector[]): Sector | null {
  for (const sector of sectors) {
    for (const filter of sector.filters) {
      const value = tags[filter.key];
      if (value && (!filter.values || filter.values.includes(value))) return sector;
    }
  }
  return null;
}

/** OSM dates can be "2021", "2021-05" or "2021-05-10". Anything else is ignored. */
function toIsoDate(value: string | null): string | null {
  if (!value) return null;
  if (/^\d{4}$/.test(value)) return `${value}-01-01`;
  if (/^\d{4}-\d{2}$/.test(value)) return `${value}-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return null;
}

const INACTIVE_PREFIXES =["disused:", "was:", "abandoned:", "demolished:"];

export function mapOsmElement(element: OsmElement, sectors: Sector[], checkedAt: string): CompanyDraft | null {
  const tags = element.tags ?? {};
  const name = tags.name?.trim();
  if (!name) return null;

  const lat = element.lat ?? element.center?.lat ?? null;
  const lng = element.lon ?? element.center?.lon ?? null;
  const ref = `${element.type}/${element.id}`;
  const osmUrl = `https://www.openstreetmap.org/${ref}`;
  const signals: Signal[] = [];

  const rawWebsite = normalizeWebsite(first(tags, "website", "contact:website", "url"));
  const socials = [
    first(tags, "contact:facebook", "facebook"),
    first(tags, "contact:instagram", "instagram"),
    first(tags, "contact:tiktok"),
    first(tags, "contact:twitter"),
    first(tags, "contact:linkedin"),
  ]
    .map((value) => (value && !/^https?:\/\//i.test(value) ? null : value))
    .filter((value): value is string => Boolean(value));

  let website = rawWebsite;
  if (rawWebsite && isSocialUrl(rawWebsite)) {
    socials.push(rawWebsite);
    website = null;
  }

  const phone = first(tags, "phone", "contact:phone", "contact:mobile", "mobile");
  const email = first(tags, "email", "contact:email");
  const street = first(tags, "addr:street");
  const number = first(tags, "addr:housenumber");
  const address = street ? `${street}${number ? `, ${number}` : ""}` : first(tags, "addr:full");
  const city = first(tags, "addr:city", "addr:town", "addr:village");
  const startDate = first(tags, "start_date", "opening_date");
  const openedAt = toIsoDate(startDate);
  const sector = matchSector(tags, sectors);

  if (!website) {
    signals.push({
      code: "no_website",
      label: "Sin web en OpenStreetMap",
      kind: "inference",
      evidence: socials.length
        ? "OpenStreetMap no registra web propia; solo perfiles en redes sociales. Pendiente de buscarla por su nombre."
        : "OpenStreetMap no registra ninguna web para este negocio. Pendiente de buscarla por su nombre.",
      source: "osm_overpass",
      strength: socials.length ? 0.8 : 1,
    });
  }

  if (phone || email || website) {
    signals.push({
      code: "contact_available",
      label: "Contacto disponible",
      kind: "fact",
      evidence: `Publicado en OpenStreetMap: ${[phone && "teléfono", email && "email", website && "web"].filter(Boolean).join(", ")}.`,
      source: "osm_overpass",
      strength: [phone, email, website].filter(Boolean).length >= 2 ? 1 : 0.6,
    });
  }

  if (openedAt) {
    const year = Number(openedAt.slice(0, 4));
    const age = new Date(checkedAt).getFullYear() - year;
    if (age >= 0 && age <= 2) {
      signals.push({
        code: "growth_signals",
        label: "Negocio de apertura reciente",
        kind: "inference",
        evidence: `Fecha de apertura en OpenStreetMap: ${openedAt}.`,
        source: "osm_overpass",
        strength: 0.7,
      });
    }
  }

  const inactiveTag = Object.keys(tags).find((key) => INACTIVE_PREFIXES.some((prefix) => key.startsWith(prefix)));
  const closedHours = /^(closed|off)$/i.test(tags.opening_hours ?? "");
  const endDate = tags.end_date && new Date(tags.end_date) < new Date(checkedAt);
  const possiblyInactive = Boolean(inactiveTag || closedHours || endDate);
  if (possiblyInactive) {
    signals.push({
      code: "possibly_inactive",
      label: "Posiblemente inactiva",
      kind: "inference",
      evidence: inactiveTag
        ? `Etiqueta "${inactiveTag}" en OpenStreetMap.`
        : closedHours
          ? "Horario marcado como cerrado en OpenStreetMap."
          : `Fecha de cierre en OpenStreetMap: ${tags.end_date}.`,
      source: "osm_overpass",
      strength: 0.8,
    });
  }

  const category = describeOsmCategory(tags);

  return {
    name,
    sector: category ?? sector?.label ?? null,
    sectorId: sector?.id ?? null,
    address: address ?? null,
    city: city ?? null,
    province: first(tags, "addr:province", "addr:state"),
    postal_code: first(tags, "addr:postcode"),
    lat,
    lng,
    website,
    socials: [...new Set(socials)],
    phone,
    email,
    opened_at: openedAt,
    // OpenStreetMap does not provide ratings or reviews. They are left empty, never invented.
    rating: null,
    review_count: null,
    primary_source: "osm_overpass",
    source_ref: ref,
    sources: [{ source: "osm_overpass", ref, checked_at: checkedAt, url: osmUrl }],
    signals,
    // Contact data comes from a collaborative map: unverified until confirmed on the official website.
    unverified_fields: [phone && "phone", email && "email", website && "website"].filter(Boolean) as string[],
    possibly_inactive: possiblyInactive,
    traits: sector?.traits ?? [],
  };
}
