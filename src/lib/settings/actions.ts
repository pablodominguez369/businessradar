"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import type { ActionResult } from "@/lib/crm/actions";
import type { Signal } from "@/lib/domain/signals";
import { computeScore } from "@/lib/scoring/score";
import { DEFAULT_WEIGHTS, normalizeWeights, type ScoringFactorId } from "@/lib/scoring/weights";
import { SOURCE_IDS } from "@/lib/sources/catalog";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

async function requireAdmin() {
  const user = await requireUser();
  if (user.profile.role !== "admin") throw new Error("forbidden");
  return user;
}

function forbidden(): ActionResult {
  return { ok: false, error: "Solo los administradores pueden cambiar esto" };
}

export async function saveSources(config: Record<string, boolean>): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    const sources = Object.fromEntries(SOURCE_IDS.map((id) => [id, { enabled: config[id] !== false }]));
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").update({ sources, updated_by: user.id }).eq("id", 1);
    if (error) return { ok: false, error: "No se pudieron guardar las fuentes" };
    revalidatePath("/ajustes");
    revalidatePath("/buscar");
    return { ok: true };
  } catch {
    return forbidden();
  }
}

const aiSchema = z.object({
  enabled: z.boolean(),
  url: z.url().refine((value) => /^https?:\/\//.test(value)),
  model: z.string().trim().min(1).max(80),
});

export async function saveAi(input: z.input<typeof aiSchema>): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    const parsed = aiSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Revisa la URL y el modelo" };
    const supabase = await createClient();
    const { error } = await supabase
      .from("app_settings")
      .update({
        ai: { ollama_enabled: parsed.data.enabled, ollama_url: parsed.data.url, ollama_model: parsed.data.model },
        updated_by: user.id,
      })
      .eq("id", 1);
    if (error) return { ok: false, error: "No se pudo guardar" };
    revalidatePath("/ajustes");
    return { ok: true };
  } catch {
    return forbidden();
  }
}

/**
 * Saves the global weights and recalculates every score with them.
 * Scores are not user-editable columns, so the recalculation uses the admin client.
 */
export async function saveWeights(raw: Record<string, number>): Promise<ActionResult & { rescored?: number }> {
  try {
    const user = await requireAdmin();
    const weights = normalizeWeights(raw);
    if (Object.values(weights).every((value) => value === 0)) {
      return { ok: false, error: "Al menos un factor debe tener peso" };
    }
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").update({ scoring_weights: weights, updated_by: user.id }).eq("id", 1);
    if (error) return { ok: false, error: "No se pudieron guardar los pesos" };

    const admin = createAdminClient();
    let rescored = 0;
    for (let from = 0; ; from += 500) {
      const { data } = await admin.from("companies").select("id, website, signals").order("id").range(from, from + 499);
      if (!data || data.length === 0) break;
      for (const company of data) {
        const result = computeScore((company.signals as unknown as Signal[]) ?? [], Boolean(company.website), weights);
        await admin
          .from("companies")
          .update({ score: result.score, score_factors: result.factors as unknown as Json })
          .eq("id", company.id);
        rescored++;
      }
      if (data.length < 500) break;
    }

    revalidatePath("/", "layout");
    return { ok: true, rescored };
  } catch {
    return forbidden();
  }
}

export async function resetWeights(): Promise<ActionResult> {
  return saveWeights(DEFAULT_WEIGHTS as Record<ScoringFactorId, number>);
}

/* ----------------------------- Users ----------------------------- */

const inviteSchema = z.object({
  email: z.email(),
  fullName: z.string().trim().max(80).optional(),
  role: z.enum(["admin", "collaborator"]),
});

export async function inviteUser(input: z.input<typeof inviteSchema>): Promise<ActionResult> {
  try {
    await requireAdmin();
  } catch {
    return forbidden();
  }
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Introduce un email válido" };

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
    data: { full_name: parsed.data.fullName },
    redirectTo: `${publicEnv.siteUrl}/activar`,
  });
  if (error) return { ok: false, error: `No se pudo enviar la invitación: ${error.message}` };
  if (parsed.data.role === "admin" && data.user) {
    await admin.from("profiles").update({ role: "admin" }).eq("id", data.user.id);
  }
  revalidatePath("/ajustes");
  return { ok: true };
}

export async function setUserRole(userId: string, role: "admin" | "collaborator"): Promise<ActionResult> {
  let me;
  try {
    me = await requireAdmin();
  } catch {
    return forbidden();
  }
  if (userId === me.id) return { ok: false, error: "No puedes cambiar tu propio rol" };
  const { error } = await createAdminClient().from("profiles").update({ role }).eq("id", userId);
  if (error) return { ok: false, error: "No se pudo cambiar el rol" };
  revalidatePath("/ajustes");
  return { ok: true };
}

/** Deletes a collaborator account and, by cascade, the prospects and history they own. */
export async function deleteUser(userId: string): Promise<ActionResult> {
  let me;
  try {
    me = await requireAdmin();
  } catch {
    return forbidden();
  }
  if (userId === me.id) return { ok: false, error: "No puedes borrar tu propia cuenta desde aquí" };
  const { error } = await createAdminClient().auth.admin.deleteUser(userId);
  if (error) return { ok: false, error: `No se pudo borrar: ${error.message}` };
  revalidatePath("/ajustes");
  return { ok: true };
}

/** Privacy: any user can delete the searches and prospects they own. */
export async function deleteMyData(confirmation: string): Promise<ActionResult> {
  const user = await requireUser();
  if (confirmation.trim().toUpperCase() !== "BORRAR") return { ok: false, error: 'Escribe "BORRAR" para confirmar' };
  const supabase = await createClient();
  const [companies, searches] = await Promise.all([
    supabase.from("companies").delete().eq("owner_id", user.id),
    supabase.from("searches").delete().eq("owner_id", user.id),
  ]);
  if (companies.error || searches.error) return { ok: false, error: "No se pudieron borrar todos los datos" };
  revalidatePath("/", "layout");
  return { ok: true };
}
