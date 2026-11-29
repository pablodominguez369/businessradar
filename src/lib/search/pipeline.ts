import "server-only";

import type { CurrentUser } from "@/lib/auth";
import { SECTOR_BY_ID, type Sector } from "@/lib/domain/sectors";
import type { ServiceId } from "@/lib/domain/services";
import type { Signal } from "@/lib/domain/signals";
import { ZONE_PRESETS } from "@/lib/domain/zones";
import { normalizeWeights, type ScoringWeights } from "@/lib/scoring/weights";
import { estimateUsage, normalizeSourcesConfig, SOURCES, type SourceId } from "@/lib/sources/catalog";
import { describeSourceError, SourceError } from "@/lib/sources/errors";
import { geocodeZone } from "@/lib/sources/nominatim";
import { mapOsmElement, type CompanyDraft } from "@/lib/sources/osm-mapper";
import { buildOverpassQuery, withinRadius, type OverpassArea } from "@/lib/sources/overpass";
import { analyzeWebsite } from "@/lib/sources/website-analysis";
import { fetchWebsite } from "@/lib/sources/website-check";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json, TablesInsert } from "@/lib/supabase/database.types";
import { domainKey, findDuplicate, phoneKey, type ExistingCompany } from "./dedupe";
import { evaluateCompany, mergeWebsiteAnalysis } from "./evaluate";
import type { OverpassPayload, SearchRequest } from "./schema";

type Admin = ReturnType<typeof createAdminClient>;

export type SearchOutcome =
  | {
      status: "completed" | "partial";
      searchId: string;
      found: number;
      incomplete: number;
      /** Companies with a website still to analyze (the client processes them in batches) */
      toAnalyze: string[];
      shortfall: number;
      notices: string[];
    }
  | {
      status: "stopped";
      searchId: string | null;
      source: SourceId;
      reason: string;
      /** Partial results already saved, if any */
      found: number;
    };

/* -------------------------------------------------------------------------- */
/* Settings and usage                                                          */
/* -------------------------------------------------------------------------- */

export async function loadSettings(admin: Admin) {
  const { data, error } = await admin.from("app_settings").select("*").eq("id", 1).single();
  if (error) throw error;
  return {
    weights: normalizeWeights(data.scoring_weights),
    sources: normalizeSourcesConfig(data.sources),
  };
}

export async function getTodayUsage(admin: Admin): Promise<Partial<Record<SourceId, number>>> {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await admin.from("source_usage").select("source, requests").eq("day", today);
  return Object.fromEntries((data ?? []).map((row) => [row.source, row.requests]));
}

async function addUsage(admin: Admin, usage: Partial<Record<SourceId, number>>) {
  const today = new Date().toISOString().slice(0, 10);
  const current = await getTodayUsage(admin);
  const rows = Object.entries(usage)
    .filter(([, count]) => (count ?? 0) > 0)
    .map(([source, count]) => ({ source, day: today, requests: (current[source as SourceId] ?? 0) + (count ?? 0) }));
  if (rows.length) await admin.from("source_usage").upsert(rows, { onConflict: "source,day" });
}

function assertWithinDailyLimit(source: SourceId, used: number, needed: number) {
  const limit = SOURCES[source].dailySoftLimit;
  if (used + needed > limit) {
    throw new SourceError(source, "daily_limit", `${used} de ${limit} consultas usadas hoy`);
  }
}

/* -------------------------------------------------------------------------- */
/* Zone resolution                                                             */
/* -------------------------------------------------------------------------- */

async function resolveArea(zone: SearchRequest["zone"], radiusFactor = 1): Promise<{ area: OverpassArea; label: string }> {
  const preset = zone.presetId ? ZONE_PRESETS.find((item) => item.id === zone.presetId) : undefined;
  const query = preset?.query ?? [zone.place, zone.province, "España"].filter(Boolean).join(", ");
  const resolved = await geocodeZone(query);
  const radius = zone.radiusKm ?? preset?.defaultRadiusKm ?? null;

  if (radius) {
    return {
      area: { kind: "radius", lat: resolved.lat, lng: resolved.lng, radiusKm: Math.min(100, radius * radiusFactor) },
      label: `${preset?.label ?? resolved.displayName} · ${Math.round(radius * radiusFactor)} km`,
    };
  }
  if (resolved.overpassAreaId) {
    return { area: { kind: "area", areaId: resolved.overpassAreaId }, label: preset?.label ?? resolved.displayName };
  }
  return { area: { kind: "bbox", bbox: resolved.boundingBox }, label: preset?.label ?? resolved.displayName };
}

/* -------------------------------------------------------------------------- */
/* Persistence                                                                 */
/* -------------------------------------------------------------------------- */

function toInsert(
  draft: CompanyDraft,
  ownerId: string,
  weights: ScoringWeights,
  services: ServiceId[],
): TablesInsert<"companies"> {
  const evaluation = evaluateCompany(draft, weights, services);
  return {
    owner_id: ownerId,
    name: draft.name,
    sector: draft.sector,
    sector_id: draft.sectorId,
    address: draft.address,
    city: draft.city,
    province: draft.province,
    postal_code: draft.postal_code,
    lat: draft.lat,
    lng: draft.lng,
    website: draft.website,
    socials: draft.socials,
    phone: draft.phone,
    email: draft.email,
    opened_at: draft.opened_at,
    rating: draft.rating,
    review_count: draft.review_count,
    score: evaluation.score,
    score_factors: evaluation.score_factors as unknown as Json,
    confidence: evaluation.confidence,
    signals: draft.signals as unknown as Json,
    recommended_services: evaluation.recommended_services,
    recommendation_reason: evaluation.recommendation_reason,
    primary_source: draft.primary_source,
    sources: draft.sources as unknown as Json,
    source_ref: draft.source_ref,
    checked_at: new Date().toISOString(),
    verified: evaluation.verified,
    unverified_fields: draft.unverified_fields,
    possibly_inactive: evaluation.possibly_inactive,
  };
}

/** Source-owned fields refreshed when a company is found again. CRM fields are never touched. */
function refreshFields(row: TablesInsert<"companies">) {
  const { owner_id: _owner, ...rest } = row;
  void _owner;
  return rest;
}

type PersistResult = { companyId: string; wasSaved: boolean; wasContacted: boolean; isNew: boolean };

async function persistDrafts(
  admin: Admin,
  user: CurrentUser,
  drafts: CompanyDraft[],
  weights: ScoringWeights,
  services: ServiceId[],
): Promise<PersistResult[]> {
  if (drafts.length === 0) return [];

  // Existing companies of this owner that could match (same OSM ref, or candidates for dedupe).
  const refs = drafts.map((draft) => draft.source_ref);
  const { data: byRef } = await admin
    .from("companies")
    .select("id, source_ref, stage, is_saved")
    .eq("owner_id", user.id)
    .eq("primary_source", "osm_overpass")
    .in("source_ref", refs);
  const refMap = new Map((byRef ?? []).map((row) => [row.source_ref, row]));

  const { data: pool } = await admin
    .from("companies")
    .select("id, name, phone_key, domain_key, city, lat, lng, stage, is_saved")
    .eq("owner_id", user.id)
    .is("merged_into", null)
    .limit(5000);
  const existing: Array<ExistingCompany & { stage: string; is_saved: boolean }> = pool ?? [];

  const results: PersistResult[] = [];
  const duplicates: TablesInsert<"duplicate_candidates">[] = [];

  for (const draft of drafts) {
    const row = toInsert(draft, user.id, weights, services);
    const sameRef = refMap.get(draft.source_ref);

    if (sameRef) {
      await admin.from("companies").update(refreshFields(row)).eq("id", sameRef.id);
      results.push({
        companyId: sameRef.id,
        wasSaved: sameRef.is_saved,
        wasContacted: sameRef.stage !== "pending",
        isNew: false,
      });
      continue;
    }

    const match = findDuplicate(draft, existing);
    if (match.kind === "certain") {
      // Clear match: merge into the existing record, filling only the gaps.
      const target = existing.find((company) => company.id === match.companyId)!;
      const { data: current } = await admin.from("companies").select("*").eq("id", target.id).single();
      if (current) {
        await admin
          .from("companies")
          .update({
            phone: current.phone ?? row.phone,
            email: current.email ?? row.email,
            website: current.website ?? row.website,
            address: current.address ?? row.address,
            sources: [...((current.sources as unknown[]) ?? []), ...draft.sources] as unknown as Json,
          })
          .eq("id", target.id);
      }
      results.push({
        companyId: target.id,
        wasSaved: target.is_saved,
        wasContacted: target.stage !== "pending",
        isNew: false,
      });
      continue;
    }

    const { data: inserted, error } = await admin.from("companies").insert(row).select("id").single();
    if (error || !inserted) {
      console.error("Insert company failed", error);
      continue;
    }
    results.push({ companyId: inserted.id, wasSaved: false, wasContacted: false, isNew: true });
    existing.push({
      id: inserted.id,
      name: draft.name,
      phone_key: phoneKey(draft.phone),
      domain_key: domainKey(draft.website),
      city: draft.city,
      lat: draft.lat,
      lng: draft.lng,
      stage: "pending",
      is_saved: false,
    });

    if (match.kind === "doubtful") {
      duplicates.push({
        company_a: match.companyId,
        company_b: inserted.id,
        reason: match.reason,
        similarity: Math.round(match.similarity * 1000) / 1000,
      });
    }
  }

  if (duplicates.length) {
    await admin.from("duplicate_candidates").upsert(duplicates, { onConflict: "company_a,company_b", ignoreDuplicates: true });
  }
  return results;
}

/* -------------------------------------------------------------------------- */
/* Search execution                                                            */
/* -------------------------------------------------------------------------- */

function sectorsOf(ids: string[]): Sector[] {
  return ids.map((id) => SECTOR_BY_ID[id]).filter(Boolean);
}

function hasLocationAndContact(draft: CompanyDraft) {
  const location = (draft.lat !== null && draft.lng !== null) || Boolean(draft.address || draft.city);
  const contact = Boolean(draft.phone || draft.email || draft.website);
  return Boolean(draft.name) && location && contact;
}

function assertSourcesUsable(enabled: SourceId[], usage: Partial<Record<SourceId, number>>) {
  for (const source of ["osm_nominatim", "osm_overpass"] as const) {
    if (!enabled.includes(source)) {
      throw new SourceError(source, "unavailable", "la fuente está desactivada en Ajustes");
    }
    assertWithinDailyLimit(source, usage[source] ?? 0, 1);
  }
}

export type OverpassPlan =
  | { status: "overpass_required"; query: string; label: string; radius?: { lat: number; lng: number; radiusKm: number } }
  | { status: "stopped"; searchId: null; source: SourceId; reason: string; found: 0 };

/**
 * Step 1 of a search: checks sources and limits, geocodes the zone (Nominatim works from the server)
 * and builds the Overpass query that the browser will run. Nothing is saved yet.
 */
export async function planOverpass(request: SearchRequest, radiusFactor = 1): Promise<OverpassPlan> {
  const admin = createAdminClient();
  const settings = await loadSettings(admin);
  const enabled = (request.sources ?? (Object.keys(settings.sources) as SourceId[])).filter(
    (source) => settings.sources[source]?.enabled,
  );
  try {
    assertSourcesUsable(enabled, await getTodayUsage(admin));
    const { area, label } = await resolveArea(request.zone, radiusFactor);
    await addUsage(admin, { osm_nominatim: 1 });
    const sectors = sectorsOf(request.sectorIds);
    // Ask for many more elements than needed: the best-scored ones are kept, the rest are dropped.
    const query = buildOverpassQuery(
      sectors.flatMap((sector) => sector.filters),
      area,
      Math.min(1500, Math.max(300, request.targetCount * 10)),
    );
    const radius = area.kind === "radius" ? { lat: area.lat, lng: area.lng, radiusKm: area.radiusKm } : undefined;
    return { status: "overpass_required", query, label, radius };
  } catch (error) {
    if (error instanceof SourceError) {
      return { status: "stopped", searchId: null, source: error.source, reason: describeSourceError(error), found: 0 };
    }
    throw error;
  }
}

function collectDrafts(request: SearchRequest, overpass: OverpassPayload) {
  const sectors = sectorsOf(request.sectorIds);
  const checkedAt = new Date().toISOString();
  const seen = new Set<string>();
  const drafts: CompanyDraft[] = [];
  for (const element of overpass.elements) {
    const draft = mapOsmElement(element, sectors, checkedAt);
    if (!draft || seen.has(draft.source_ref)) continue;
    if (overpass.radius && draft.lat !== null && draft.lng !== null && !withinRadius(overpass.radius, draft.lat, draft.lng)) continue;
    seen.add(draft.source_ref);
    drafts.push(draft);
  }
  return { drafts, label: overpass.label };
}

/** Picks up to `target` complete prospects (best preliminary score first) and up to `target` incomplete ones. */
function selectDrafts(drafts: CompanyDraft[], target: number, weights: ScoringWeights, services: ServiceId[]) {
  const ranked = drafts
    .map((draft) => ({ draft, score: evaluateCompany(draft, weights, services).score }))
    .sort((a, b) => b.score - a.score);
  const complete = ranked.filter(({ draft }) => hasLocationAndContact(draft)).slice(0, target);
  const incomplete = ranked.filter(({ draft }) => !hasLocationAndContact(draft)).slice(0, target);
  return { complete: complete.map(({ draft }) => draft), incomplete: incomplete.map(({ draft }) => draft) };
}

export async function runSearch(
  user: CurrentUser,
  request: SearchRequest,
  overpass: OverpassPayload,
  options: { existingSearchId?: string; excludeCompanyIds?: string[] } = {},
): Promise<SearchOutcome> {
  const admin = createAdminClient();
  const settings = await loadSettings(admin);
  const enabled = (request.sources ?? (Object.keys(settings.sources) as SourceId[])).filter(
    (source) => settings.sources[source]?.enabled,
  );
  const usage = await getTodayUsage(admin);

  let searchId = options.existingSearchId ?? null;
  if (!searchId) {
    const { data, error } = await admin
      .from("searches")
      .insert({
        owner_id: user.id,
        mode: request.mode,
        params: request as unknown as Json,
        sources: enabled,
        target_count: request.targetCount,
        status: "running",
      })
      .select("id")
      .single();
    if (error || !data) throw error ?? new Error("No se pudo crear la búsqueda");
    searchId = data.id;
  } else {
    await admin.from("searches").update({ status: "running", stop_reason: null }).eq("id", searchId);
  }

  try {
    assertSourcesUsable(enabled, usage);
    const { drafts, label } = collectDrafts(request, overpass);
    await addUsage(admin, { osm_overpass: 1 });

    const { complete, incomplete } = selectDrafts(drafts, request.targetCount, settings.weights, request.services);
    const persisted = await persistDrafts(admin, user, [...complete, ...incomplete], settings.weights, request.services);
    const exclude = new Set(options.excludeCompanyIds ?? []);
    const fresh = persisted.filter((item) => !exclude.has(item.companyId));

    if (fresh.length) {
      await admin.from("search_results").upsert(
        fresh.map((item) => ({
          search_id: searchId!,
          company_id: item.companyId,
          was_saved: item.wasSaved,
          was_contacted: item.wasContacted,
        })),
        { onConflict: "search_id,company_id", ignoreDuplicates: true },
      );
    }

    const counts = await countResults(admin, searchId!);
    const shortfall = Math.max(0, request.targetCount - counts.complete);
    const status = shortfall > 0 ? "partial" : "completed";
    const notices: string[] = [];
    if (shortfall > 0) {
      notices.push(
        `Se han encontrado ${counts.complete} prospectos completos de los ${request.targetCount} buscados en ${label}. Las fuentes gratuitas no tienen más datos para estos criterios.`,
      );
    }

    // Website analysis happens in follow-up batches (keeps each request short on serverless).
    let toAnalyze: string[] = [];
    if (enabled.includes("website_check")) {
      const { data } = await admin
        .from("search_results")
        .select("company_id, companies!inner(website)")
        .eq("search_id", searchId!)
        .not("companies.website", "is", null);
      toAnalyze = (data ?? []).map((row) => row.company_id);
      const used = usage.website_check ?? 0;
      const limit = SOURCES.website_check.dailySoftLimit;
      if (used + toAnalyze.length > limit) {
        notices.push(
          `El análisis web está limitado a ${limit} webs al día (${used} usadas). Solo se analizarán ${Math.max(0, limit - used)}.`,
        );
        toAnalyze = toAnalyze.slice(0, Math.max(0, limit - used));
      }
    }

    await admin
      .from("searches")
      .update({
        status,
        found_count: counts.complete,
        incomplete_count: counts.incomplete,
        usage: mergeUsage(await currentSearchUsage(admin, searchId!), { osm_nominatim: 1, osm_overpass: 1 }) as Json,
        finished_at: new Date().toISOString(),
      })
      .eq("id", searchId!);

    return { status, searchId: searchId!, found: counts.complete, incomplete: counts.incomplete, toAnalyze, shortfall, notices };
  } catch (error) {
    if (error instanceof SourceError) {
      const reason = describeSourceError(error);
      const counts = await countResults(admin, searchId!);
      await admin
        .from("searches")
        .update({ status: "stopped", stop_reason: reason, found_count: counts.complete, incomplete_count: counts.incomplete })
        .eq("id", searchId!);
      return { status: "stopped", searchId, source: error.source, reason, found: counts.complete };
    }
    await admin.from("searches").update({ status: "failed", stop_reason: "Error interno" }).eq("id", searchId!);
    throw error;
  }
}

async function countResults(admin: Admin, searchId: string) {
  const { data } = await admin
    .from("search_results")
    .select("company_id, companies!inner(is_complete)")
    .eq("search_id", searchId);
  const rows = data ?? [];
  const complete = rows.filter((row) => row.companies.is_complete).length;
  return { complete, incomplete: rows.length - complete };
}

async function currentSearchUsage(admin: Admin, searchId: string) {
  const { data } = await admin.from("searches").select("usage").eq("id", searchId).single();
  return (data?.usage ?? {}) as Partial<Record<SourceId, number>>;
}

function mergeUsage(a: Partial<Record<SourceId, number>>, b: Partial<Record<SourceId, number>>) {
  const result = { ...a };
  for (const [key, value] of Object.entries(b)) {
    result[key as SourceId] = (result[key as SourceId] ?? 0) + (value ?? 0);
  }
  return result;
}

/* -------------------------------------------------------------------------- */
/* Website analysis batches                                                    */
/* -------------------------------------------------------------------------- */

export const ANALYZE_BATCH_SIZE = 6;

export async function analyzeBatch(user: CurrentUser, searchId: string, companyIds: string[]) {
  const admin = createAdminClient();
  const { data: search } = await admin.from("searches").select("id, owner_id, params, usage").eq("id", searchId).single();
  if (!search || (search.owner_id !== user.id && user.profile.role !== "admin")) {
    return { error: "Búsqueda no encontrada" as const };
  }

  const settings = await loadSettings(admin);
  if (!settings.sources.website_check.enabled) {
    return { error: "El análisis web está desactivado en Ajustes" as const };
  }
  const used = (await getTodayUsage(admin)).website_check ?? 0;
  try {
    assertWithinDailyLimit("website_check", used, companyIds.length);
  } catch (error) {
    if (error instanceof SourceError) {
      return { stopped: true as const, source: error.source, reason: describeSourceError(error) };
    }
    throw error;
  }

  const services = ((search.params as unknown as SearchRequest).services ?? []) as ServiceId[];
  const { data: rows } = await admin
    .from("search_results")
    .select("company_id")
    .eq("search_id", searchId)
    .in("company_id", companyIds.slice(0, ANALYZE_BATCH_SIZE));
  const allowed = (rows ?? []).map((row) => row.company_id);
  const { data: companies } = await admin.from("companies").select("*").in("id", allowed);

  const outcomes = await Promise.all(
    (companies ?? []).map(async (company) => {
      if (!company.website) return { id: company.id, analyzed: false };
      const traits = (company.sector_id && SECTOR_BY_ID[company.sector_id]?.traits) || [];
      const fetched = await fetchWebsite(company.website);
      const analysis = analyzeWebsite(fetched, traits);
      const merged = mergeWebsiteAnalysis(
        {
          website: company.website,
          phone: company.phone,
          email: company.email,
          socials: company.socials,
          signals: (company.signals as unknown as Signal[]) ?? [],
          unverified_fields: company.unverified_fields,
        },
        analysis,
      );
      const evaluation = evaluateCompany(merged, settings.weights, services);
      const sources: unknown[] = Array.isArray(company.sources) ? company.sources : [];
      await admin
        .from("companies")
        .update({
          phone: merged.phone,
          email: merged.email,
          socials: merged.socials,
          signals: merged.signals as unknown as Json,
          unverified_fields: merged.unverified_fields,
          score: evaluation.score,
          score_factors: evaluation.score_factors as unknown as Json,
          confidence: evaluation.confidence,
          recommended_services: evaluation.recommended_services,
          recommendation_reason: evaluation.recommendation_reason,
          possibly_inactive: evaluation.possibly_inactive,
          verified: evaluation.verified,
          checked_at: new Date().toISOString(),
          sources: [
            ...sources.filter((item) => (item as { source?: string }).source !== "website_check"),
            { source: "website_check", ref: company.website, checked_at: new Date().toISOString(), url: company.website },
          ] as unknown as Json,
        })
        .eq("id", company.id);
      return { id: company.id, analyzed: fetched.ok || fetched.reason !== "blocked" };
    }),
  );

  const analyzed = outcomes.filter((outcome) => outcome.analyzed).length;
  await addUsage(admin, { website_check: analyzed });
  await admin
    .from("searches")
    .update({ usage: mergeUsage((search.usage ?? {}) as Partial<Record<SourceId, number>>, { website_check: analyzed }) as Json })
    .eq("id", searchId);

  return { analyzed, processed: outcomes.map((outcome) => outcome.id) };
}

export { estimateUsage };
