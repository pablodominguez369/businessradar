import type { Metadata } from "next";

import { ComingSoon } from "@/components/layout/coming-soon";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Buscar" };

export default function BuscarPage() {
  return (
    <>
      <PageHeader title="Buscar" description="Búsqueda manual de prospectos en las zonas que elijas." />
      <ComingSoon phase={2} items={["Búsqueda rápida: zona, sector, cantidad objetivo y servicios", "Búsqueda avanzada con fuentes, radio, puntuación y filtros", "Límites y consumo estimado de cada fuente antes de buscar", "Parada y confirmación si una fuente falla o alcanza su límite"]} />
    </>
  );
}
