"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { setPasswordSchema, type SetPasswordInput } from "@/lib/validation/auth";

export async function setPassword(input: SetPasswordInput): Promise<{ error: string } | undefined> {
  const parsed = setPasswordSchema.safeParse(input);
  if (!parsed.success) return { error: "Revisa los datos introducidos" };

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return { error: "El enlace de activación ha caducado. Pide uno nuevo." };

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    data: { full_name: parsed.data.fullName },
  });
  if (error) return { error: "No se pudo guardar la contraseña. Inténtalo de nuevo." };

  // full_name is self-editable through RLS; activated_at is not, so it is set with the admin client.
  await supabase.from("profiles").update({ full_name: parsed.data.fullName }).eq("id", userId);
  await createAdminClient()
    .from("profiles")
    .update({ activated_at: new Date().toISOString() })
    .eq("id", userId)
    .is("activated_at", null);

  redirect("/");
}
