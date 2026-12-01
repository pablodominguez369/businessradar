import { NextResponse, type NextRequest } from "next/server";

import { geminiConfig } from "@/lib/ai/gemini";
import { jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const MAX_AI_BATCH = 10;

/** Best-scored complete prospects of a search that have no recent AI analysis (most promising first). */
export async function GET(_request: NextRequest, context: RouteContext<"/api/searches/[id]/ai-candidates">) {
  try {
    await assertUser();
    const { id } = await context.params;
    if (!geminiConfig().configured) {
      return NextResponse.json({ error: "La IA no está configurada: falta GEMINI_API_KEY en Vercel." }, { status: 503 });
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("search_results")
      .select("company_id, companies!inner(score, is_complete, ai_analyzed_at, merged_into)")
      .eq("search_id", id)
      .is("companies.merged_into", null);
    if (error) throw error;

    const monthAgo = Date.now() - 30 * 24 * 3600 * 1000;
    const ids = (data ?? [])
      .filter((row) => !row.companies.ai_analyzed_at || new Date(row.companies.ai_analyzed_at).getTime() < monthAgo)
      .sort((a, b) => Number(b.companies.is_complete) - Number(a.companies.is_complete) || b.companies.score - a.companies.score)
      .slice(0, MAX_AI_BATCH)
      .map((row) => row.company_id);
    return NextResponse.json({ ids, total: data?.length ?? 0 });
  } catch (error) {
    return jsonError(error);
  }
}
