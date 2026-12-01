import "server-only";

import { assertUser, HttpError } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Loads a company the caller can see (RLS) and, for writes, checks edit permission in the database.
 * AI columns are then written with the admin client: the authenticated role cannot update them.
 */
export async function loadCompany(id: string, options: { requireEdit: boolean }) {
  const user = await assertUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "Empresa no encontrada");
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("*").eq("id", id).maybeSingle();
  if (!company) throw new HttpError(404, "Empresa no encontrada");
  if (options.requireEdit) {
    const { data: canEdit } = await supabase.rpc("can_edit_company", { target_company: id });
    if (canEdit !== true) throw new HttpError(403, "No tienes permiso para modificar esta empresa");
  }
  return { user, company, admin: createAdminClient() };
}
