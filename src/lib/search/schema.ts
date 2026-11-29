import { z } from "zod";

import { SERVICE_IDS, type ServiceId } from "@/lib/domain/services";
import { OPPORTUNITY_TYPE_IDS, type OpportunityType } from "@/lib/domain/signals";
import { SECTORS } from "@/lib/domain/sectors";
import { SOURCE_IDS, type SourceId } from "@/lib/sources/catalog";

const sectorIds = SECTORS.map((sector) => sector.id) as [string, ...string[]];

export const zoneSchema = z
  .object({
    presetId: z.string().optional(),
    /** Free text city / town / area, used when no preset is chosen */
    place: z.string().trim().max(120).optional(),
    province: z.string().trim().max(60).optional(),
    radiusKm: z.number().min(1).max(100).nullable().optional(),
  })
  .refine((zone) => Boolean(zone.presetId) || Boolean(zone.place && zone.place.length >= 2), {
    error: "Elige una zona o escribe una ciudad",
    path: ["place"],
  });

export const advancedFiltersSchema = z.object({
  opportunityTypes: z.array(z.enum(OPPORTUNITY_TYPE_IDS as [OpportunityType, ...OpportunityType[]])).default([]),
  scoreMin: z.number().int().min(0).max(100).default(0),
  scoreMax: z.number().int().min(0).max(100).default(100),
  recommendedService: z.enum(SERVICE_IDS as [ServiceId, ...ServiceId[]]).nullable().default(null),
  website: z.enum(["any", "with", "without"]).default("any"),
  openedAfter: z.string().date().nullable().default(null),
  ratingMin: z.number().min(0).max(5).nullable().default(null),
  reviewsMin: z.number().int().min(0).nullable().default(null),
  requirePhone: z.boolean().default(false),
  requireEmail: z.boolean().default(false),
  requireWebsite: z.boolean().default(false),
  status: z.enum(["any", "new", "saved", "contacted"]).default("any"),
  confidence: z.enum(["any", "high", "medium", "low"]).default("any"),
});

export const searchRequestSchema = z.object({
  mode: z.enum(["quick", "advanced"]),
  zone: zoneSchema,
  sectorIds: z.array(z.enum(sectorIds)).min(1, { error: "Elige al menos un sector" }),
  targetCount: z.number().int().min(1).max(500),
  services: z.array(z.enum(SERVICE_IDS as [ServiceId, ...ServiceId[]])).min(1, { error: "Elige al menos un servicio" }),
  sources: z.array(z.enum(SOURCE_IDS as [SourceId, ...SourceId[]])).min(1).optional(),
  filters: advancedFiltersSchema.optional(),
});

export type SearchRequest = z.infer<typeof searchRequestSchema>;
export type SearchRequestInput = z.input<typeof searchRequestSchema>;
export type AdvancedFilters = z.infer<typeof advancedFiltersSchema>;

export const expandRequestSchema = z.object({
  /** Multiplies the radius of the original search (only for radius searches) */
  radiusFactor: z.number().min(1).max(4).default(2),
  /** Optional extra sectors to include */
  extraSectorIds: z.array(z.enum(sectorIds)).default([]),
  /** Explicit confirmation from the user (the brief requires permission before expanding) */
  confirmed: z.literal(true),
});
export type ExpandRequest = z.infer<typeof expandRequestSchema>;

/**
 * OSM elements fetched by the browser from Overpass (see overpass-client.ts).
 * Untrusted input: validated, size-capped and only ever saved as prospects owned by the requesting user.
 */
const osmElementSchema = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number().int().positive(),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  center: z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).optional(),
  tags: z
    .record(z.string().max(100), z.string().max(1000))
    .refine((tags) => Object.keys(tags).length <= 200, { error: "Demasiadas etiquetas" })
    .optional(),
});

export const overpassPayloadSchema = z.object({
  label: z.string().trim().min(1).max(200),
  elements: z.array(osmElementSchema).max(1500),
  /** Present for radius searches: elements outside the circle are dropped */
  radius: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), radiusKm: z.number().positive().max(100) }).optional(),
});
export type OverpassPayload = z.infer<typeof overpassPayloadSchema>;
