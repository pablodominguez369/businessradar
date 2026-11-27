/** Preset zones from the brief. Free text cities are also accepted. */
export type ZonePreset = {
  id: string;
  label: string;
  /** Query sent to Nominatim */
  query: string;
  /** Default radius in km when the zone is used as a center point. null = use the administrative area. */
  defaultRadiusKm: number | null;
  /** Rough size hint shown before searching */
  size: "city" | "province" | "region";
};

export const ZONE_PRESETS: ZonePreset[] = [
  {
    id: "jerez",
    label: "Jerez de la Frontera y alrededores",
    query: "Jerez de la Frontera, Cádiz, España",
    defaultRadiusKm: 15,
    size: "city",
  },
  {
    id: "cadiz-province",
    label: "Provincia de Cádiz",
    query: "Provincia de Cádiz, Andalucía, España",
    defaultRadiusKm: null,
    size: "province",
  },
  {
    id: "andalucia",
    label: "Toda Andalucía",
    query: "Andalucía, España",
    defaultRadiusKm: null,
    size: "region",
  },
];

export const ANDALUSIAN_PROVINCES = ["Almería", "Cádiz", "Córdoba", "Granada", "Huelva", "Jaén", "Málaga", "Sevilla"];
