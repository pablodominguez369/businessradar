import type { Metadata } from "next";

import { ComingSoon } from "@/components/layout/coming-soon";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Resultados" };

export default function ResultadosPage() {
  return (
    <>
      <PageHeader title="Resultados" description="Prospectos de tus búsquedas, ordenados por puntuación." />
      <ComingSoon phase={2} items={["Tabla, tarjetas y mapa sincronizados", "Resumen y gráficos por sector, ubicación, puntuación y necesidad", "Sección separada de prospectos incompletos", "Botón Ampliar búsqueda con confirmación"]} />
    </>
  );
}
