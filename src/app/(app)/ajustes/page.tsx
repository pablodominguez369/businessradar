import type { Metadata } from "next";

import { ComingSoon } from "@/components/layout/coming-soon";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Ajustes" };

export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" description="Fuentes, puntuación, usuarios, exportación y copia de seguridad." />
      <ComingSoon phase={4} items={["Fuentes activables con sus límites", "Pesos globales de puntuación", "Gestión de usuarios y permisos por lista", "Exportación CSV, Excel y PDF", " copia de seguridad completa"]} />
    </>
  );
}
