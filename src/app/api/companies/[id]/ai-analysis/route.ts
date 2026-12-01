import { NextResponse, type NextRequest } from "next/server";

import { runDeepAnalysis } from "@/lib/ai/deep-analysis";
import { jsonError } from "@/lib/api";
import { loadCompany } from "@/lib/companies/access";

export const maxDuration = 120;

/** Deep analysis of one company with the AI (Gemini). Only public business data is sent. */
export async function POST(_request: NextRequest, context: RouteContext<"/api/companies/[id]/ai-analysis">) {
  try {
    const { id } = await context.params;
    const { company, admin } = await loadCompany(id, { requireEdit: true });
    const analysis = await runDeepAnalysis(admin, company);
    return NextResponse.json({ analysis });
  } catch (error) {
    return jsonError(error);
  }
}
