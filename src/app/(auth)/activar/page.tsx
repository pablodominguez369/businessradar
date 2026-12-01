import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { ActivateForm } from "./activate-form";

export const metadata: Metadata = { title: "Activar cuenta" };

export default async function ActivatePage() {
  // The session is created by /auth/confirm when the invitation link is opened.
  const user = await getCurrentUser();
  if (!user) redirect("/login?error=invalid_link");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Activa tu cuenta</CardTitle>
        <CardDescription>{user.email} · Elige tu contraseña para entrar.</CardDescription>
      </CardHeader>
      <CardContent>
        <ActivateForm defaultName={user.profile.full_name ?? undefined} />
      </CardContent>
    </Card>
  );
}
