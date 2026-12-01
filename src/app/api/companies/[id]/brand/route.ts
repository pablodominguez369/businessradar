import { NextResponse, type NextRequest } from "next/server";

import { jsonError } from "@/lib/api";
import { brandForDisplay, extractBrand, saveBrand } from "@/lib/brand/service";
import { normalizeBrand } from "@/lib/brand/types";
import { loadCompany } from "@/lib/companies/access";

export const maxDuration = 60;

/** Current brand kit (logo, colors, photos) with browser-ready image URLs. */
export async function GET(_request: NextRequest, context: RouteContext<"/api/companies/[id]/brand">) {
  try {
    const { id } = await context.params;
    const { company, admin } = await loadCompany(id, { requireEdit: false });
    return NextResponse.json({ brand: await brandForDisplay(admin, normalizeBrand(company.brand)) });
  } catch (error) {
    return jsonError(error);
  }
}

/** Re-reads logo, colors and photos from the business website (uploads are kept). */
export async function POST(_request: NextRequest, context: RouteContext<"/api/companies/[id]/brand">) {
  try {
    const { id } = await context.params;
    const { company, admin } = await loadCompany(id, { requireEdit: true });
    const brand = await extractBrand(admin, company);
    await saveBrand(admin, company.id, brand);
    return NextResponse.json({ brand: await brandForDisplay(admin, brand) });
  } catch (error) {
    return jsonError(error);
  }
}
