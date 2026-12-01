import { NextResponse, type NextRequest } from "next/server";

import { jsonError } from "@/lib/api";
import { HttpError } from "@/lib/auth";
import { addUpload, brandForDisplay } from "@/lib/brand/service";
import { loadCompany } from "@/lib/companies/access";

export const maxDuration = 60;

/** Upload of a logo or photo (e.g. saved from the business's Instagram), stored in a private bucket. */
export async function POST(request: NextRequest, context: RouteContext<"/api/companies/[id]/brand/upload">) {
  try {
    const { id } = await context.params;
    const { company, admin } = await loadCompany(id, { requireEdit: true });
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    const kind = form?.get("kind");
    if (!(file instanceof File) || (kind !== "logo" && kind !== "photo")) {
      throw new HttpError(400, "Falta la imagen o el tipo (logo o foto)");
    }
    const brand = await addUpload(admin, company, kind, file);
    return NextResponse.json({ brand: await brandForDisplay(admin, brand) });
  } catch (error) {
    return jsonError(error);
  }
}
