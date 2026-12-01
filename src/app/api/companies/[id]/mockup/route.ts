import { NextResponse, type NextRequest } from "next/server";

import { generateMockup } from "@/lib/ai/mockup";
import type { StoredMockup } from "@/lib/ai/schemas";
import { jsonError } from "@/lib/api";
import { HttpError } from "@/lib/auth";
import { brandForDisplay } from "@/lib/brand/service";
import { normalizeBrand } from "@/lib/brand/types";
import { loadCompany } from "@/lib/companies/access";
import { renderMockupHtml } from "@/lib/mockup/render";

export const maxDuration = 120;

/** Generates (or regenerates) the mockup texts with the AI. */
export async function POST(_request: NextRequest, context: RouteContext<"/api/companies/[id]/mockup">) {
  try {
    const { id } = await context.params;
    const { company, admin } = await loadCompany(id, { requireEdit: true });
    const mockup = await generateMockup(admin, company);
    return NextResponse.json({ mockup });
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * The mockup as a standalone HTML page. `?download=1` embeds uploaded images so the file
 * works offline and can be sent to the client.
 */
export async function GET(request: NextRequest, context: RouteContext<"/api/companies/[id]/mockup">) {
  try {
    const { id } = await context.params;
    const { company, admin, user } = await loadCompany(id, { requireEdit: false });
    const mockup = company.mockup as unknown as StoredMockup | null;
    if (!mockup?.content) throw new HttpError(404, "Todavía no hay simulación para esta empresa");

    const download = request.nextUrl.searchParams.get("download") === "1";
    const brand = await brandForDisplay(admin, normalizeBrand(company.brand), download ? "inline" : "signed");
    const html = renderMockupHtml({
      name: company.name,
      sector: company.sector,
      city: company.city,
      address: company.address,
      phone: company.phone,
      email: company.email,
      socials: company.socials,
      logoUrl: brand.logoUrl,
      photoUrls: brand.photoUrls,
      colors: brand.colors,
      content: mockup.content,
      author: user.profile.full_name,
      generatedCount: brand.generatedCount,
    });

    const slug = company.name.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "propuesta";
    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        // The page never runs scripts; images may come from the business website.
        "Content-Security-Policy": "default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline'; frame-ancestors 'self'",
        ...(download ? { "Content-Disposition": `attachment; filename="web-${slug}.html"` } : {}),
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
