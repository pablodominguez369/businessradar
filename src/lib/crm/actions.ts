"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/lib/supabase/database.types";

export type ActionResult = { ok: true } | { ok: false; error: string };

const uuid = z.uuid();
const STAGES = ["pending", "contacted", "interested", "client", "discarded"] as const;

function fail(error: string): ActionResult {
  return { ok: false, error };
}

function done(...paths: string[]): ActionResult {
  for (const path of paths) revalidatePath(path);
  return { ok: true };
}

/* ----------------------------- Company (CRM fields) ----------------------------- */

export async function updateStage(companyId: string, stage: Enums<"prospect_stage">): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(companyId).success || !STAGES.includes(stage)) return fail("Datos no válidos");
  const supabase = await createClient();
  const { error, count } = await supabase.from("companies").update({ stage }, { count: "exact" }).eq("id", companyId);
  if (error || count === 0) return fail("No tienes permiso para cambiar la etapa de este prospecto");
  return done(`/prospectos/${companyId}`, "/crm");
}

export async function setSaved(companyId: string, saved: boolean): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(companyId).success) return fail("Datos no válidos");
  const supabase = await createClient();
  const { error, count } = await supabase.from("companies").update({ is_saved: saved }, { count: "exact" }).eq("id", companyId);
  if (error || count === 0) return fail("No se pudo guardar el cambio");
  return done(`/prospectos/${companyId}`, "/crm");
}

/** The app never excludes a possibly inactive company on its own: the user decides here. */
export async function resolveInactive(companyId: string, decision: "discard" | "keep"): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(companyId).success) return fail("Datos no válidos");
  const supabase = await createClient();
  const update = decision === "discard" ? { stage: "discarded" as const } : { possibly_inactive: false };
  const { error, count } = await supabase.from("companies").update(update, { count: "exact" }).eq("id", companyId);
  if (error || count === 0) return fail("No se pudo actualizar el prospecto");
  return done(`/prospectos/${companyId}`);
}

export async function saveProposal(companyId: string, proposal: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(companyId).success || proposal.length > 20_000) return fail("Datos no válidos");
  const supabase = await createClient();
  const { error, count } = await supabase.from("companies").update({ proposal }, { count: "exact" }).eq("id", companyId);
  if (error || count === 0) return fail("No se pudo guardar la propuesta");
  return done(`/prospectos/${companyId}`);
}

export async function toggleFavorite(companyId: string, favorite: boolean): Promise<ActionResult> {
  const user = await requireUser();
  if (!uuid.safeParse(companyId).success) return fail("Datos no válidos");
  const supabase = await createClient();
  const { error } = favorite
    ? await supabase.from("favorites").upsert({ user_id: user.id, company_id: companyId })
    : await supabase.from("favorites").delete().eq("user_id", user.id).eq("company_id", companyId);
  if (error) return fail("No se pudo actualizar favoritos");
  return done(`/prospectos/${companyId}`, "/crm");
}

/* ----------------------------- Notes and activity ----------------------------- */

const noteSchema = z.object({ companyId: uuid, body: z.string().trim().min(1).max(5000) });

export async function addNote(input: z.input<typeof noteSchema>): Promise<ActionResult> {
  await requireUser();
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return fail("Escribe la nota");
  const supabase = await createClient();
  const { error } = await supabase.from("notes").insert({ company_id: parsed.data.companyId, body: parsed.data.body });
  if (error) return fail("No tienes permiso para añadir notas a este prospecto");
  return done(`/prospectos/${parsed.data.companyId}`);
}

export async function deleteNote(noteId: string, companyId: string): Promise<ActionResult> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("notes").delete().eq("id", noteId);
  if (error) return fail("No se pudo borrar la nota");
  return done(`/prospectos/${companyId}`);
}

const activitySchema = z.object({
  companyId: uuid,
  type: z.enum(["call", "email", "meeting"]),
  summary: z.string().trim().min(1).max(2000),
  occurredAt: z.string().optional(),
  markContacted: z.boolean().default(false),
});

export async function addActivity(input: z.input<typeof activitySchema>): Promise<ActionResult> {
  await requireUser();
  const parsed = activitySchema.safeParse(input);
  if (!parsed.success) return fail("Describe la actividad");
  const supabase = await createClient();
  const { error } = await supabase.from("activities").insert({
    company_id: parsed.data.companyId,
    type: parsed.data.type,
    summary: parsed.data.summary,
    occurred_at: parsed.data.occurredAt ? new Date(parsed.data.occurredAt).toISOString() : new Date().toISOString(),
  });
  if (error) return fail("No tienes permiso para registrar actividad en este prospecto");
  if (parsed.data.markContacted) {
    await supabase.from("companies").update({ stage: "contacted" }).eq("id", parsed.data.companyId).eq("stage", "pending");
  }
  return done(`/prospectos/${parsed.data.companyId}`, "/crm");
}

/* ----------------------------- Tasks and reminders ----------------------------- */

const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  companyId: uuid.nullable().optional(),
  dueAt: z.string().optional(),
  remindAt: z.string().optional(),
});

export async function addTask(input: z.input<typeof taskSchema>): Promise<ActionResult> {
  await requireUser();
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return fail("Escribe la tarea");
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({
    title: parsed.data.title,
    company_id: parsed.data.companyId ?? null,
    due_at: parsed.data.dueAt ? new Date(parsed.data.dueAt).toISOString() : null,
    remind_at: parsed.data.remindAt ? new Date(parsed.data.remindAt).toISOString() : null,
  });
  if (error) return fail("No se pudo crear la tarea");
  return done("/crm", "/", parsed.data.companyId ? `/prospectos/${parsed.data.companyId}` : "/crm");
}

export async function setTaskDone(taskId: string, isDone: boolean): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(taskId).success) return fail("Datos no válidos");
  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({ done: isDone, done_at: isDone ? new Date().toISOString() : null })
    .eq("id", taskId);
  if (error) return fail("No se pudo actualizar la tarea");
  return done("/crm", "/");
}

export async function deleteTask(taskId: string): Promise<ActionResult> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", taskId);
  if (error) return fail("No se pudo borrar la tarea");
  return done("/crm", "/");
}

/* ----------------------------- Lists and sharing ----------------------------- */

const listSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).optional(),
  kind: z.enum(["sector", "city", "service", "custom"]),
  expiresAt: z.string().optional(),
});

export async function createList(input: z.input<typeof listSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) return fail("Pon un nombre a la lista");
  const supabase = await createClient();
  const { error } = await supabase.from("lists").insert({
    owner_id: user.id,
    name: parsed.data.name,
    description: parsed.data.description || null,
    kind: parsed.data.kind,
    expires_at: parsed.data.expiresAt ? new Date(parsed.data.expiresAt).toISOString() : null,
  });
  if (error) return fail("No se pudo crear la lista");
  return done("/crm");
}

export async function updateListExpiry(listId: string, expiresAt: string | null): Promise<ActionResult> {
  await requireUser();
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("lists")
    .update({ expires_at: expiresAt ? new Date(expiresAt).toISOString() : null }, { count: "exact" })
    .eq("id", listId);
  if (error || count === 0) return fail("Solo el propietario o un administrador puede cambiar la caducidad");
  return done("/crm");
}

export async function deleteList(listId: string): Promise<ActionResult> {
  await requireUser();
  const supabase = await createClient();
  const { error, count } = await supabase.from("lists").delete({ count: "exact" }).eq("id", listId);
  if (error || count === 0) return fail("Solo el propietario o un administrador puede borrar la lista");
  return done("/crm");
}

export async function addToList(listId: string, companyId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!uuid.safeParse(listId).success || !uuid.safeParse(companyId).success) return fail("Datos no válidos");
  const supabase = await createClient();
  const { error } = await supabase.from("list_items").upsert({ list_id: listId, company_id: companyId, added_by: user.id });
  if (error) return fail("No tienes permiso de edición en esa lista");
  return done(`/prospectos/${companyId}`, "/crm");
}

export async function removeFromList(listId: string, companyId: string): Promise<ActionResult> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("list_items").delete().eq("list_id", listId).eq("company_id", companyId);
  if (error) return fail("No tienes permiso de edición en esa lista");
  return done(`/prospectos/${companyId}`, "/crm");
}

export async function shareList(listId: string, userId: string, permission: "view" | "edit"): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(listId).success || !uuid.safeParse(userId).success) return fail("Datos no válidos");
  const supabase = await createClient();
  const { error } = await supabase.from("list_members").upsert({ list_id: listId, user_id: userId, permission });
  if (error) return fail("Solo el propietario de la lista o un administrador puede compartirla");
  return done("/crm");
}

export async function unshareList(listId: string, userId: string): Promise<ActionResult> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("list_members").delete().eq("list_id", listId).eq("user_id", userId);
  if (error) return fail("No se pudo quitar el acceso");
  return done("/crm");
}

/* ----------------------------- Duplicates ----------------------------- */

export async function dismissDuplicate(candidateId: string): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("duplicate_candidates")
    .update({ status: "dismissed", resolved_at: new Date().toISOString(), resolved_by: user.id }, { count: "exact" })
    .eq("id", candidateId);
  if (error || count === 0) return fail("No se pudo descartar");
  return done("/crm");
}

/**
 * Merges B into A after the user confirms they are the same company.
 * Permission is checked through RLS (the user must be able to edit both); the move itself
 * uses the admin client because merged_into and source data are not user-editable columns.
 */
export async function mergeDuplicate(candidateId: string): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: candidate } = await supabase
    .from("duplicate_candidates")
    .select("id, company_a, company_b, status")
    .eq("id", candidateId)
    .single();
  if (!candidate || candidate.status !== "pending") return fail("Este duplicado ya está resuelto");

  const [{ data: canA }, { data: canB }] = await Promise.all([
    supabase.rpc("can_edit_company", { target_company: candidate.company_a }),
    supabase.rpc("can_edit_company", { target_company: candidate.company_b }),
  ]);
  if (!canA || !canB) return fail("Necesitas permiso de edición sobre las dos fichas");

  const admin = createAdminClient();
  const { data: companies } = await admin.from("companies").select("*").in("id", [candidate.company_a, candidate.company_b]);
  const keep = companies?.find((company) => company.id === candidate.company_a);
  const drop = companies?.find((company) => company.id === candidate.company_b);
  if (!keep || !drop) return fail("No se encontraron las fichas");

  await admin
    .from("companies")
    .update({
      phone: keep.phone ?? drop.phone,
      email: keep.email ?? drop.email,
      website: keep.website ?? drop.website,
      address: keep.address ?? drop.address,
      socials: [...new Set([...keep.socials, ...drop.socials])],
      sources: [...((keep.sources as unknown[]) ?? []), ...((drop.sources as unknown[]) ?? [])] as never,
      is_saved: keep.is_saved || drop.is_saved,
      proposal: keep.proposal ?? drop.proposal,
    })
    .eq("id", keep.id);

  // Move CRM history to the surviving record.
  await Promise.all([
    admin.from("notes").update({ company_id: keep.id }).eq("company_id", drop.id),
    admin.from("activities").update({ company_id: keep.id }).eq("company_id", drop.id),
    admin.from("tasks").update({ company_id: keep.id }).eq("company_id", drop.id),
  ]);
  const { data: items } = await admin.from("list_items").select("list_id, added_by").eq("company_id", drop.id);
  if (items?.length) {
    await admin
      .from("list_items")
      .upsert(items.map((item) => ({ list_id: item.list_id, company_id: keep.id, added_by: item.added_by })), { ignoreDuplicates: true });
  }

  await admin.from("companies").update({ merged_into: keep.id }).eq("id", drop.id);
  await admin
    .from("duplicate_candidates")
    .update({ status: "merged", resolved_at: new Date().toISOString(), resolved_by: user.id })
    .eq("id", candidate.id);

  return done("/crm", `/prospectos/${keep.id}`);
}
