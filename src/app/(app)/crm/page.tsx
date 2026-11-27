import type { Metadata } from "next";

import { ComingSoon } from "@/components/layout/coming-soon";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "CRM" };

export default function CrmPage() {
  return (
    <>
      <PageHeader title="CRM" description="Favoritos, listas, notas, historial, tareas y etapas." />
      <ComingSoon phase={3} items={["Ficha de prospecto con señales (hecho vs. inferencia) y puntuación explicada", "Propuesta editable que abre tu cliente de correo", "Listas compartidas con permisos y caducidad", "Historial de llamadas, emails y reuniones", " tareas y recordatorios"]} />
    </>
  );
}
