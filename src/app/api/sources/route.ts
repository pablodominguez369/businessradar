import { NextResponse } from "next/server";

import { jsonError } from "@/lib/api";
import { assertUser } from "@/lib/auth";
import { getTodayUsage, loadSettings } from "@/lib/search/pipeline";
import { SOURCES, SOURCE_IDS } from "@/lib/sources/catalog";
import { createAdminClient } from "@/lib/supabase/admin";

/** Source catalog with enabled state, limits and today's consumption (shown before searching). */
export async function GET() {
  try {
    await assertUser();
    const admin = createAdminClient();
    const [settings, usage] = await Promise.all([loadSettings(admin), getTodayUsage(admin)]);
    return NextResponse.json({
      sources: SOURCE_IDS.map((id) => ({
        id,
        ...SOURCES[id],
        enabled: settings.sources[id].enabled,
        usedToday: usage[id] ?? 0,
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
