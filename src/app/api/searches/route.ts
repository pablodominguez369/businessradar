import { NextResponse, type NextRequest } from "next/server";

import { jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth";
import { runSearch } from "@/lib/search/pipeline";
import { searchRequestSchema } from "@/lib/search/schema";

export const maxDuration = 60;

/**
 * Starts a manual search (searches are never triggered automatically): geocodes the zone, reads the
 * businesses from the local OpenStreetMap table, then scores, deduplicates and saves the prospects.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await assertUser();
    const body = await request.json().catch(() => null);
    const parsed = searchRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Revisa los criterios de búsqueda", issues: parsed.error.issues }, { status: 400 });
    }

    const outcome = await runSearch(user, parsed.data);
    return NextResponse.json(outcome, { status: outcome.status === "stopped" ? 409 : 200 });
  } catch (error) {
    return jsonError(error);
  }
}
