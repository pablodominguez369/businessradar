import type { Metadata } from "next";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

const ERROR_MESSAGES: Record<string, string> = {
  invalid_link: "El enlace no es válido o ha caducado. Pide al administrador que te envíe otro.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const errorKey = typeof params.error === "string" ? params.error : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Iniciar sesión</CardTitle>
        <CardDescription>Accede con tu email y contraseña.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {errorKey && ERROR_MESSAGES[errorKey] && (
          <p role="alert" className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
            {ERROR_MESSAGES[errorKey]}
          </p>
        )}
        <LoginForm next={next} />
      </CardContent>
    </Card>
  );
}
