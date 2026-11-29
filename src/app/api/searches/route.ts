import { NextResponse, type NextRequest } from "next/server";

import { jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth";
import { planOverpass, runSearch } from "@/lib/search/pipeline";
import { overpassPayloadSchema, searchRequestSchema } from "@/lib/search/schema";

export const maxDuration = 60;

/**
 * Starts a manual search (searches are never triggered automatically), in two calls:
 * 1. Without `overpass`: geocodes the zone and returns the Overpass query for the browser to run.
 * 2. With `overpass` (the elements the browser fetched): scores, deduplicates and saves the prospects.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await assertUser();
    const body = (await request.json().catch(() => null)) as { overpass?: unknown } | null;
    const parsed = searchRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Revisa los criterios de búsqueda", issues: parsed.error.issues }, { status: 400 });
    }

    if (body?.overpass === undefined) {
      const plan = await planOverpass(parsed.data);
      return NextResponse.json(plan, { status: plan.status === "stopped" ? 409 : 200 });
    }

    const overpass = overpassPayloadSchema.safeParse(body.overpass);
    if (!overpass.success) {
      return NextResponse.json({ error: "Los datos recibidos de OpenStreetMap no son válidos" }, { status: 400 });
    }
    const outcome = await runSearch(user, parsed.data, overpass.data);
    return NextResponse.json(outcome, { status: outcome.status === "stopped" ? 409 : 200 });
  } catch (error) {
    return jsonError(error);
  }
}
