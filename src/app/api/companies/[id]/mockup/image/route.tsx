import type { NextRequest } from "next/server";

import type { StoredMockup } from "@/lib/ai/schemas";
import { jsonError } from "@/lib/api";
import { HttpError } from "@/lib/auth";
import { brandForPicture } from "@/lib/brand/service";
import { normalizeBrand } from "@/lib/brand/types";
import { loadCompany } from "@/lib/companies/access";
import { renderPreviewPicture } from "@/lib/mockup/picture";

export const maxDuration = 60;

/**
 * The website preview as a single PNG ("cómo quedaría su web"). Nothing is published: it is
 * just a picture to show or attach to the email. `?download=1` returns it as a file.
 */
export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/companies/[id]/mockup/image">,
) {
  try {
    const { id } = await context.params;
    const { company, admin } = await loadCompany(id, { requireEdit: false });
    const mockup = company.mockup as unknown as StoredMockup | null;
    if (!mockup?.content)
      throw new HttpError(404, "Todavía no hay vista previa para esta empresa");

    // Real photos in the same order the AI saw them; Google Maps photos are fetched on the fly
    // (Google does not allow storing them) and their authors are credited in the picture.
    const brand = await brandForPicture(admin, company, normalizeBrand(company.brand));
    const slug =
      company.name
        .normalize("NFD")
        .replace(/[^\w]+/g, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase() || "negocio";
    const response = renderPreviewPicture({
      company,
      brand,
      content: mockup.content,
      slug,
      credits: brand.credits,
    });

    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "private, no-store");
    if (request.nextUrl.searchParams.get("download") === "1") {
      headers.set(
        "Content-Disposition",
        `attachment; filename="vista-previa-${slug}.png"`,
      );
    }
    return new Response(response.body, { status: response.status, headers });
  } catch (error) {
    return jsonError(error);
  }
}
