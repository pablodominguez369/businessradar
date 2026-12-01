import { NextResponse, type NextRequest } from "next/server";

import { jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth";
import { runSearch } from "@/lib/search/pipeline";
import { expandRequestSchema, searchRequestSchema } from "@/lib/search/schema";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/**
 * Expands a search that did not reach its target (bigger radius and/or more sectors).
 * Requires explicit confirmation: the brief forbids expanding without the user's permission.
 */
export async function POST(request: NextRequest, context: RouteContext<"/api/searches/[id]/expand">) {
  try {
    const user = await assertUser();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = expandRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Confirma la ampliación de la búsqueda" }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: search } = await supabase.from("searches").select("id, owner_id, params").eq("id", id).single();
    if (!search || search.owner_id !== user.id) {
      return NextResponse.json({ error: "Búsqueda no encontrada" }, { status: 404 });
    }

    const original = searchRequestSchema.parse(search.params);
    const { data: existing } = await supabase.from("search_results").select("company_id").eq("search_id", id);

    const expanded = {
      ...original,
      sectorIds: [...new Set([...original.sectorIds, ...parsed.data.extraSectorIds])],
      // Keep the same target: the expansion only looks further for the missing prospects.
      zone: {
        ...original.zone,
        radiusKm: original.zone.radiusKm ?? null,
      },
    };

    const outcome = await runSearch(user, expanded, {
      existingSearchId: id,
      excludeCompanyIds: (existing ?? []).map((row) => row.company_id),
      radiusFactor: parsed.data.radiusFactor,
    });

    // Persist the expanded criteria so later expansions start from them.
    await supabase
      .from("searches")
      .update({ params: { ...expanded, expandedRadiusFactor: parsed.data.radiusFactor } })
      .eq("id", id);

    return NextResponse.json(outcome, { status: outcome.status === "stopped" ? 409 : 200 });
  } catch (error) {
    return jsonError(error);
  }
}
