import type { ServiceId } from "@/lib/domain/services";
import type { ScoreFactor, Signal } from "@/lib/domain/signals";
import type { Tables } from "@/lib/supabase/database.types";
import type { AdvancedFilters } from "./schema";

export type ResultRow = {
  id: string;
  name: string;
  sector: string | null;
  city: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  socials: string[];
  openedAt: string | null;
  rating: number | null;
  reviewCount: number | null;
  score: number;
  scoreFactors: ScoreFactor[];
  confidence: "high" | "medium" | "low";
  signals: Signal[];
  recommendedServices: ServiceId[];
  recommendationReason: string | null;
  stage: Tables<"companies">["stage"];
  isSaved: boolean;
  isComplete: boolean;
  possiblyInactive: boolean;
  verified: boolean;
  unverifiedFields: string[];
  checkedAt: string;
  primarySource: string;
  wasSaved: boolean;
  wasContacted: boolean;
};

export function toResultRow(
  company: Tables<"companies">,
  flags: { was_saved: boolean; was_contacted: boolean },
): ResultRow {
  return {
    id: company.id,
    name: company.name,
    sector: company.sector,
    city: company.city,
    address: company.address,
    lat: company.lat,
    lng: company.lng,
    website: company.website,
    phone: company.phone,
    email: company.email,
    socials: company.socials,
    openedAt: company.opened_at,
    rating: company.rating,
    reviewCount: company.review_count,
    score: company.score,
    scoreFactors: (company.score_factors as unknown as ScoreFactor[]) ?? [],
    confidence: company.confidence,
    signals: (company.signals as unknown as Signal[]) ?? [],
    recommendedServices: company.recommended_services as ServiceId[],
    recommendationReason: company.recommendation_reason,
    stage: company.stage,
    isSaved: company.is_saved,
    isComplete: company.is_complete ?? false,
    possiblyInactive: company.possibly_inactive,
    verified: company.verified,
    unverifiedFields: company.unverified_fields,
    checkedAt: company.checked_at,
    primarySource: company.primary_source,
    wasSaved: flags.was_saved,
    wasContacted: flags.was_contacted,
  };
}

export type ResultFilters = AdvancedFilters & { text: string };

export const EMPTY_FILTERS: ResultFilters = {
  text: "",
  opportunityTypes: [],
  scoreMin: 0,
  scoreMax: 100,
  recommendedService: null,
  website: "any",
  openedAfter: null,
  ratingMin: null,
  reviewsMin: null,
  requirePhone: false,
  requireEmail: false,
  requireWebsite: false,
  status: "any",
  confidence: "any",
};

export function activeFilterCount(filters: ResultFilters) {
  let count = 0;
  if (filters.text) count++;
  if (filters.opportunityTypes.length) count++;
  if (filters.scoreMin > 0 || filters.scoreMax < 100) count++;
  if (filters.recommendedService) count++;
  if (filters.website !== "any") count++;
  if (filters.openedAfter) count++;
  if (filters.ratingMin !== null) count++;
  if (filters.reviewsMin !== null) count++;
  if (filters.requirePhone || filters.requireEmail || filters.requireWebsite) count++;
  if (filters.status !== "any") count++;
  if (filters.confidence !== "any") count++;
  return count;
}

export function applyFilters(rows: ResultRow[], filters: ResultFilters) {
  const text = filters.text.trim().toLowerCase();
  return rows.filter((row) => {
    if (text && ![row.name, row.sector, row.city, row.address].some((value) => value?.toLowerCase().includes(text))) return false;
    if (filters.opportunityTypes.length && !row.signals.some((signal) => filters.opportunityTypes.includes(signal.code as never)))
      return false;
    if (row.score < filters.scoreMin || row.score > filters.scoreMax) return false;
    if (filters.recommendedService && !row.recommendedServices.includes(filters.recommendedService)) return false;
    if (filters.website === "with" && !row.website) return false;
    if (filters.website === "without" && row.website) return false;
    if (filters.openedAfter && (!row.openedAt || row.openedAt < filters.openedAfter)) return false;
    if (filters.ratingMin !== null && (row.rating === null || row.rating < filters.ratingMin)) return false;
    if (filters.reviewsMin !== null && (row.reviewCount === null || row.reviewCount < filters.reviewsMin)) return false;
    if (filters.requirePhone && !row.phone) return false;
    if (filters.requireEmail && !row.email) return false;
    if (filters.requireWebsite && !row.website) return false;
    if (filters.status === "new" && (row.wasSaved || row.wasContacted)) return false;
    if (filters.status === "saved" && !(row.isSaved || row.wasSaved)) return false;
    if (filters.status === "contacted" && !(row.wasContacted || row.stage !== "pending")) return false;
    if (filters.confidence !== "any" && row.confidence !== filters.confidence) return false;
    return true;
  });
}

export type SortKey = "score" | "name" | "city" | "sector" | "confidence";
export type SortState = { key: SortKey; desc: boolean };

const CONFIDENCE_ORDER = { low: 0, medium: 1, high: 2 } as const;

export function sortRows(rows: ResultRow[], sort: SortState) {
  const factor = sort.desc ? -1 : 1;
  return [...rows].sort((a, b) => {
    let result = 0;
    if (sort.key === "score") result = a.score - b.score;
    else if (sort.key === "confidence") result = CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence];
    else result = (a[sort.key] ?? "").localeCompare(b[sort.key] ?? "", "es");
    // Ties: higher score first, then name.
    return result * factor || b.score - a.score || a.name.localeCompare(b.name, "es");
  });
}

export const CONFIDENCE_LABELS = { high: "Alta", medium: "Media", low: "Baja" } as const;

export const STAGE_LABELS: Record<Tables<"companies">["stage"], string> = {
  pending: "Pendiente",
  contacted: "Contactado",
  interested: "Interesado",
  client: "Cliente",
  discarded: "Descartado",
};
