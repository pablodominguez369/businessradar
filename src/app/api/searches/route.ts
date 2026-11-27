import { NextResponse, type NextRequest } from "next/server";

import { jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth";
import { runSearch } from "@/lib/search/pipeline";
import { searchRequestSchema } from "@/lib/search/schema";

// Overpass queries for large areas can take a while.
export const maxDuration = 60;

/** Starts a manual search. Searches are never triggered automatically. */
export async function POST(request: NextRequest) {
  try {
    const user = await assertUser();
    const parsed = searchRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Revisa los criterios de búsqueda", issues: parsed.error.issues }, { status: 400 });
    }
    const outcome = await runSearch(user, parsed.data);
    return NextResponse.json(outcome, { status: outcome.status === "stopped" ? 409 : 200 });
  } catch (error) {
    return jsonError(error);
  }
}
