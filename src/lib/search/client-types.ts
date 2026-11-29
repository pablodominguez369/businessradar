import type { SourceId } from "@/lib/sources/catalog";

/** JSON returned by POST /api/searches and /api/searches/[id]/expand */
export type SearchApiOutcome =
  | {
      status: "completed" | "partial";
      searchId: string;
      found: number;
      incomplete: number;
      toAnalyze: string[];
      shortfall: number;
      notices: string[];
    }
  | {
      status: "stopped";
      searchId: string | null;
      source: SourceId;
      reason: string;
      found: number;
    }
  | {
      /** Step 1 of a search: the browser must run this Overpass query and send back the elements */
      status: "overpass_required";
      query: string;
      label: string;
      radius?: { lat: number; lng: number; radiusKm: number };
    };

export type SourceInfo = {
  id: SourceId;
  label: string;
  description: string;
  limits: string;
  policyUrl: string | null;
  dailySoftLimit: number;
  required: boolean;
  enabled: boolean;
  usedToday: number;
};
