/**
 * Turns the AI's design decisions into a concrete page plan: which blocks, in which order, with
 * which photo each. Pure and deterministic, shared by the PNG preview and the HTML mockup.
 */
import type { BusinessType, MockupContent, MockupSection, MockupStyle } from "@/lib/ai/schemas";

export type CatalogItem = { group: string; name: string; text: string; photo?: string };

export type PagePlan = {
  businessType: BusinessType;
  style: MockupStyle;
  sections: MockupSection[];
  hero?: string;
  about?: string;
  gallery: string[];
  catalog: CatalogItem[];
  catalogTitle: string;
  nav: string[];
  hasCart: boolean;
};

const LEGACY_STYLE: Record<MockupContent["layout"], MockupStyle> = {
  elegante: { mode: "dark", corners: "sharp", hero: "centered", type: "classic" },
  calido: { mode: "warm", corners: "round", hero: "overlay", type: "modern" },
  minimal: { mode: "light", corners: "soft", hero: "banner", type: "modern" },
  moderno: { mode: "light", corners: "soft", hero: "split", type: "bold" },
};

const DEFAULT_SECTIONS: Record<BusinessType, MockupSection[]> = {
  restaurante: ["about", "menu", "booking", "gallery"],
  bar_cafe: ["about", "menu", "gallery", "highlights"],
  tienda: ["products", "about", "highlights", "gallery"],
  bodega: ["about", "products", "booking", "gallery"],
  alojamiento: ["about", "rooms", "booking", "gallery"],
  belleza: ["services", "appointment", "about", "gallery"],
  salud: ["about", "services", "appointment", "highlights"],
  gimnasio: ["about", "services", "appointment", "gallery"],
  taller: ["services", "quote", "about", "highlights"],
  academia: ["about", "services", "quote", "gallery"],
  profesional: ["about", "services", "quote", "highlights"],
  oficios: ["services", "about", "gallery", "quote"],
  otro: ["about", "highlights", "gallery"],
};

const CATALOG_TITLES: Partial<Record<MockupSection, string>> = {
  menu: "Nuestra carta",
  products: "Tienda online",
  services: "Servicios",
  rooms: "Habitaciones",
};

export const NAV_LABELS: Record<MockupSection, string> = {
  about: "Nosotros",
  menu: "Carta",
  booking: "Reservas",
  products: "Tienda",
  services: "Servicios",
  appointment: "Pedir cita",
  rooms: "Habitaciones",
  quote: "Presupuesto",
  highlights: "Qué ofrecemos",
  gallery: "Galería",
};

const CATALOG_SECTIONS: MockupSection[] = ["menu", "products", "services", "rooms"];

/** Business type from the AI, or guessed from the category for previews made before it existed. */
export function businessTypeOf(content: MockupContent, sectorId: string | null, category: string | null): BusinessType {
  if (content.business_type && content.business_type !== "otro") return content.business_type;
  const text = `${category ?? ""}`.toLowerCase();
  if (/restaur|pizz|asador|marisquer|venta\b|freidur/.test(text)) return "restaurante";
  if (/\bbar\b|caf[eé]|tabanco|pub|cervecer|helader/.test(text)) return "bar_cafe";
  const bySector: Record<string, BusinessType> = {
    hospitality: "restaurante",
    lodging: "alojamiento",
    retail: "tienda",
    beauty: "belleza",
    health: "salud",
    automotive: "taller",
    professional: "profesional",
    fitness: "gimnasio",
    education: "academia",
    crafts: "oficios",
    wineries: "bodega",
  };
  return (sectorId && bySector[sectorId]) || content.business_type || "otro";
}

/**
 * @param photos Data URIs or URLs, index-stable: the AI's photo numbers are 1-based positions in it.
 */
export function planPage(content: MockupContent, photos: string[], businessType: BusinessType): PagePlan {
  const style = content.style ?? LEGACY_STYLE[content.layout] ?? LEGACY_STYLE.moderno;
  const used = new Set<number>();
  const take = (number?: number | null): string | undefined => {
    const wanted = number ? number - 1 : -1;
    if (wanted >= 0 && wanted < photos.length && !used.has(wanted)) {
      used.add(wanted);
      return photos[wanted];
    }
    const free = photos.findIndex((_, index) => !used.has(index));
    if (free === -1) return undefined;
    used.add(free);
    return photos[free];
  };

  const catalogRaw = (content.catalog ?? []).filter((item) => item.name);
  let sections = (content.sections?.length ? content.sections : DEFAULT_SECTIONS[businessType]).filter((section) => {
    if (CATALOG_SECTIONS.includes(section)) return catalogRaw.length >= 2;
    if (section === "highlights") return content.highlights.length > 0;
    if (section === "about") return Boolean(content.about);
    return true;
  });
  // Only one catalog block: the first one the AI listed.
  const firstCatalog = sections.find((section) => CATALOG_SECTIONS.includes(section));
  sections = sections.filter((section) => !CATALOG_SECTIONS.includes(section) || section === firstCatalog).slice(0, 6);

  const hero = take(content.photos?.hero);
  const about = sections.includes("about") ? take(content.photos?.about) : undefined;
  const wantsItemPhotos = firstCatalog === "products" || firstCatalog === "rooms";
  const catalogLimit = firstCatalog === "rooms" ? 3 : firstCatalog === "products" ? 8 : firstCatalog === "services" ? 6 : 10;
  const catalog = catalogRaw.slice(0, catalogLimit).map((item) => ({
    group: item.group,
    name: item.name,
    text: item.text,
    photo: item.photo ? take(item.photo) : undefined,
  }));
  if (wantsItemPhotos) for (const item of catalog) item.photo ??= take();
  const gallery: string[] = [];
  if (sections.includes("gallery")) {
    for (const number of content.photos?.gallery ?? []) {
      const photo = take(number);
      if (photo) gallery.push(photo);
    }
    while (gallery.length < 3) {
      const photo = take();
      if (!photo) break;
      gallery.push(photo);
    }
    if (!gallery.length) sections = sections.filter((section) => section !== "gallery");
  }

  return {
    businessType,
    style,
    sections,
    hero,
    about,
    gallery,
    catalog,
    catalogTitle: content.catalog_title || (firstCatalog ? CATALOG_TITLES[firstCatalog] ?? "" : ""),
    nav: sections.filter((section) => section !== "highlights").slice(0, 4).map((section) => NAV_LABELS[section]),
    hasCart: sections.includes("products"),
  };
}
