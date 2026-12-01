/** Normalization identical to the SQL trigger companies_normalize_keys(). */
export function nameKey(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

export function phoneKey(phone: string | null | undefined) {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits ? digits.slice(-9) : null;
}

export function domainKey(website: string | null | undefined) {
  if (!website) return null;
  const value = website
    .toLowerCase()
    .replace(/^(https?:\/\/)?(www\.)?/, "")
    .replace(/[/?#].*$/, "");
  return value || null;
}

function trigrams(value: string) {
  const padded = `  ${value} `;
  const set = new Set<string>();
  for (let i = 0; i < padded.length - 2; i++) set.add(padded.slice(i, i + 3));
  return set;
}

/** Trigram similarity (0..1), equivalent in spirit to pg_trgm similarity(). */
export function nameSimilarity(a: string, b: string) {
  const ta = trigrams(nameKey(a));
  const tb = trigrams(nameKey(b));
  let shared = 0;
  for (const gram of ta) if (tb.has(gram)) shared++;
  const union = ta.size + tb.size - shared;
  return union === 0 ? 0 : shared / union;
}

export function distanceMeters(
  a: { lat: number | null; lng: number | null },
  b: { lat: number | null; lng: number | null },
) {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export type ExistingCompany = {
  id: string;
  name: string;
  phone_key: string | null;
  domain_key: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
};

export type DuplicateMatch =
  | { kind: "none" }
  | { kind: "certain"; companyId: string; reason: string }
  | { kind: "doubtful"; companyId: string; reason: string; similarity: number };

/**
 * Certain match (auto-merge): same phone or same web domain AND a similar name.
 * Doubtful match (warn the user, never merge): very similar name nearby, or shared contact with a different name.
 */
export function findDuplicate(
  draft: { name: string; phone: string | null; website: string | null; city: string | null; lat: number | null; lng: number | null },
  existing: ExistingCompany[],
): DuplicateMatch {
  const draftPhone = phoneKey(draft.phone);
  const draftDomain = domainKey(draft.website);
  let doubtful: DuplicateMatch = { kind: "none" };

  for (const company of existing) {
    const similarity = nameSimilarity(draft.name, company.name);
    const samePhone = Boolean(draftPhone && company.phone_key === draftPhone);
    const sameDomain = Boolean(draftDomain && company.domain_key === draftDomain);
    const distance = distanceMeters(draft, company);
    const near = distance !== null ? distance < 150 : Boolean(draft.city && company.city && nameKey(draft.city) === nameKey(company.city));

    if ((samePhone || sameDomain) && similarity >= 0.45) {
      return {
        kind: "certain",
        companyId: company.id,
        reason: `${samePhone ? "Mismo teléfono" : "Mismo dominio web"} y nombre similar`,
      };
    }

    const candidateScore = similarity;
    const currentScore = doubtful.kind === "doubtful" ? doubtful.similarity : 0;

    if ((samePhone || sameDomain) && candidateScore > currentScore) {
      doubtful = {
        kind: "doubtful",
        companyId: company.id,
        reason: `${samePhone ? "Mismo teléfono" : "Mismo dominio web"} pero nombre distinto`,
        similarity,
      };
    } else if (similarity >= 0.7 && near && candidateScore > currentScore) {
      doubtful = {
        kind: "doubtful",
        companyId: company.id,
        reason: "Nombre muy parecido en la misma ubicación",
        similarity,
      };
    }
  }

  return doubtful;
}
