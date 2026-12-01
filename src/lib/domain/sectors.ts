/**
 * Sector catalog mapped to OpenStreetMap tags.
 * Each filter becomes an Overpass selector: nwr[key~"^(v1|v2)$"]["name"]
 */
export type OsmTagFilter = { key: string; values?: string[] };

export type Sector = {
  id: string;
  label: string;
  filters: OsmTagFilter[];
  /** Typical digital needs used by the recommendation rules */
  traits: Array<"bookings" | "ecommerce" | "catalog" | "appointments" | "local_seo">;
};

export const SECTORS: Sector[] = [
  {
    id: "hospitality",
    label: "Hostelería (bares, restaurantes, cafeterías)",
    filters: [{ key: "amenity", values: ["restaurant", "cafe", "bar", "pub", "fast_food", "ice_cream"] }],
    traits: ["bookings", "local_seo"],
  },
  {
    id: "lodging",
    label: "Alojamiento (hoteles, hostales, apartamentos)",
    filters: [{ key: "tourism", values: ["hotel", "guest_house", "hostel", "apartment", "motel"] }],
    traits: ["bookings", "local_seo"],
  },
  {
    id: "retail",
    label: "Comercio y tiendas",
    filters: [{ key: "shop" }],
    traits: ["ecommerce", "catalog", "local_seo"],
  },
  {
    id: "beauty",
    label: "Peluquerías y estética",
    filters: [{ key: "shop", values: ["hairdresser", "beauty", "cosmetics", "massage", "tattoo"] }],
    traits: ["appointments", "local_seo"],
  },
  {
    id: "health",
    label: "Salud (clínicas, dentistas, fisioterapia)",
    filters: [
      { key: "amenity", values: ["dentist", "clinic", "doctors", "veterinary"] },
      { key: "healthcare", values: ["physiotherapist", "dentist", "clinic", "doctor", "optometrist", "psychotherapist"] },
    ],
    traits: ["appointments", "local_seo"],
  },
  {
    id: "automotive",
    label: "Talleres y automoción",
    filters: [{ key: "shop", values: ["car_repair", "car", "tyres", "motorcycle", "car_parts"] }],
    traits: ["appointments", "catalog"],
  },
  {
    id: "professional",
    label: "Servicios profesionales (asesorías, abogados, inmobiliarias)",
    filters: [{ key: "office", values: ["lawyer", "accountant", "tax_advisor", "estate_agent", "insurance", "architect", "consulting"] }],
    traits: ["local_seo", "appointments"],
  },
  {
    id: "fitness",
    label: "Deporte y gimnasios",
    filters: [{ key: "leisure", values: ["fitness_centre", "sports_centre", "dance"] }],
    traits: ["bookings", "appointments"],
  },
  {
    id: "education",
    label: "Academias y formación",
    filters: [{ key: "amenity", values: ["driving_school", "language_school", "music_school", "school", "training"] }],
    traits: ["bookings", "local_seo"],
  },
  {
    id: "crafts",
    label: "Oficios y reformas",
    filters: [{ key: "craft" }],
    traits: ["local_seo", "catalog"],
  },
  {
    id: "wineries",
    label: "Bodegas y productos locales",
    filters: [
      { key: "craft", values: ["winery", "distillery", "brewery"] },
      { key: "shop", values: ["wine", "alcohol", "deli", "farm"] },
    ],
    traits: ["ecommerce", "bookings", "catalog"],
  },
];

export const SECTOR_BY_ID = Object.fromEntries(SECTORS.map((sector) => [sector.id, sector])) as Record<string, Sector>;

/** Best-effort human label for a raw OSM tag (e.g. amenity=restaurant -> "Restaurante"). */
const TAG_LABELS: Record<string, string> = {
  restaurant: "Restaurante",
  cafe: "Cafetería",
  bar: "Bar",
  pub: "Pub",
  fast_food: "Comida rápida",
  ice_cream: "Heladería",
  hotel: "Hotel",
  guest_house: "Hostal / casa de huéspedes",
  hostel: "Albergue",
  apartment: "Apartamentos",
  motel: "Motel",
  hairdresser: "Peluquería",
  beauty: "Centro de estética",
  dentist: "Dentista",
  clinic: "Clínica",
  doctors: "Consulta médica",
  veterinary: "Veterinario",
  physiotherapist: "Fisioterapia",
  car_repair: "Taller mecánico",
  lawyer: "Abogados",
  accountant: "Asesoría contable",
  tax_advisor: "Asesoría fiscal",
  estate_agent: "Inmobiliaria",
  insurance: "Seguros",
  architect: "Arquitectura",
  fitness_centre: "Gimnasio",
  sports_centre: "Centro deportivo",
  driving_school: "Autoescuela",
  language_school: "Academia de idiomas",
  winery: "Bodega",
};

export function describeOsmCategory(tags: Record<string, string>): string | null {
  for (const key of ["amenity", "shop", "tourism", "office", "healthcare", "leisure", "craft"]) {
    const value = tags[key];
    if (value) return TAG_LABELS[value] ?? `${key}: ${value.replaceAll("_", " ")}`;
  }
  return null;
}
