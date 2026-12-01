import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth";
import { analyzeBatch, ANALYZE_BATCH_SIZE } from "@/lib/search/pipeline";

export const maxDuration = 60;

const bodySchema = z.object({
  companyIds: z.array(z.uuid()).min(1).max(ANALYZE_BATCH_SIZE),
});

/** Analyzes the websites of a small batch of companies from a search. */
export async function POST(request: NextRequest, context: RouteContext<"/api/searches/[id]/analyze">) {
  try {
    const user = await assertUser();
    const { id } = await context.params;
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Lote no válido" }, { status: 400 });

    const result = await analyzeBatch(user, id, parsed.data.companyIds);
    if ("error" in result) return NextResponse.json(result, { status: 404 });
    if ("stopped" in result) return NextResponse.json(result, { status: 409 });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
