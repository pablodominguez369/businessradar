import { NextResponse, type NextRequest } from "next/server";

import { assertAdmin, HttpError } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { inviteUserSchema } from "@/lib/validation/auth";

function errorResponse(error: unknown) {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(error);
  return NextResponse.json({ error: "Error inesperado" }, { status: 500 });
}

/** Lists team members (admin only). */
export async function GET() {
  try {
    await assertAdmin();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, full_name, role, activated_at, created_at")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ users: data });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Invites a collaborator by email. They set their own password through the activation link. */
export async function POST(request: NextRequest) {
  try {
    await assertAdmin();
    const body = await request.json().catch(() => null);
    const parsed = inviteUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos no válidos", issues: parsed.error.issues }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
      data: { full_name: parsed.data.fullName },
      redirectTo: `${publicEnv.siteUrl}/activar`,
    });
    if (error) {
      return NextResponse.json({ error: `No se pudo enviar la invitación: ${error.message}` }, { status: 400 });
    }

    if (parsed.data.role === "admin" && data.user) {
      await admin.from("profiles").update({ role: "admin" }).eq("id", data.user.id);
    }

    return NextResponse.json({ userId: data.user?.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
