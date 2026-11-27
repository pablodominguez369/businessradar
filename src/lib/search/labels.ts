import { SECTOR_BY_ID } from "@/lib/domain/sectors";
import { ZONE_PRESETS } from "@/lib/domain/zones";
import type { SearchRequest } from "@/lib/search/schema";

/** Short human label for a saved search: "27 nov · Jerez · Restauración". */
export function searchLabel(params: SearchRequest, createdAt: string) {
  const zone = ZONE_PRESETS.find((preset) => preset.id === params.zone.presetId)?.label ?? params.zone.place ?? "Zona";
  const sectors = params.sectorIds.map((id) => SECTOR_BY_ID[id]?.label.split(" (")[0] ?? id).join(", ");
  const date = new Date(createdAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short" });
  return `${date} · ${zone} · ${sectors}`;
}
