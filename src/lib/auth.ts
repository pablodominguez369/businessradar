import "server-only";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

export type CurrentUser = {
  id: string;
  email: string;
  profile: Tables<"profiles">;
};

/** Returns the authenticated user (JWT verified with getClaims) and their profile, or null. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;

  const userId = data.claims.sub;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).single();
  if (!profile) return null;

  return { id: userId, email: profile.email, profile };
}

/** For Server Components / Server Actions: redirects to /login when there is no session. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** For Route Handlers: throws HttpError(401/403) instead of redirecting. */
export async function assertAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "No autenticado");
  if (user.profile.role !== "admin") throw new HttpError(403, "Solo los administradores pueden hacer esto");
  return user;
}

/** For Route Handlers: throws HttpError(401) when there is no session. */
export async function assertUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "No autenticado");
  return user;
}
