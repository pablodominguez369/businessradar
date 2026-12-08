import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { mockupContentSchema } from "@/lib/ai/schemas";
import { renderPreviewPicture } from "@/lib/mockup/picture";

// Set PICTURE_OUT=/some/dir to render sample previews there and look at them.
const dir = process.env.PICTURE_OUT;

async function photo(from: string, to: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
    <rect width="1200" height="800" fill="url(#g)"/><circle cx="820" cy="380" r="220" fill="#ffffff" opacity="0.18"/></svg>`;
  return `data:image/jpeg;base64,${(await sharp(Buffer.from(svg)).jpeg().toBuffer()).toString("base64")}`;
}

const company = { name: "Alboronía", address: "Calle Latorre, 8", city: "Jerez de la Frontera", phone: "+34 956 32 29 15", email: "hola@alboronia.es" };
const shared = { hero_text: "Un sitio cercano en el centro de Jerez, con producto de la tierra.", about: "Negocio familiar con años en el barrio, producto local y trato cercano. Ven a conocernos y déjate aconsejar.", highlights: [{ title: "Producto local", text: "Trabajamos con proveedores de la zona." }, { title: "Trato cercano", text: "Te conocemos por tu nombre." }, { title: "En el centro", text: "A dos pasos de la Plaza del Arenal." }], cta_hint: "", image_prompts: [], palette: null };

const cases = {
  restaurante: { sector_id: "hospitality", colors: { primary: "#8c3b1e", secondary: "#2b1d16", accent: "#d9a441" }, content: { ...shared, tagline: "Cocina andaluza de siempre", cta_label: "Reservar mesa", business_type: "restaurante", style: { mode: "dark", corners: "sharp", hero: "centered", type: "classic" }, sections: ["about", "menu", "booking", "gallery"], catalog_title: "Nuestra carta", catalog: [{ group: "Entrantes", name: "Croquetas de puchero", text: "Caseras, de la abuela" }, { group: "Entrantes", name: "Tortillitas de camarones", text: "Finas y crujientes" }, { group: "Guisos", name: "Alboronía", text: "El guiso que nos da nombre" }, { group: "Guisos", name: "Berza jerezana", text: "Los jueves" }, { group: "Postres", name: "Tocino de cielo", text: "Con yema de Jerez" }, { group: "Vinos", name: "Fino en rama", text: "De bodegas del Marco" }], photos: { hero: 2, about: 1, gallery: [3, 4, 5] } } },
  tienda: { sector_id: "retail", colors: { primary: "#0f766e", secondary: "#134e4a", accent: "#f97316" }, content: { ...shared, tagline: "Moda local con estilo propio", cta_label: "Comprar ahora", business_type: "tienda", style: { mode: "light", corners: "round", hero: "split", type: "bold" }, sections: ["products", "highlights", "about"], catalog_title: "Novedades", catalog: [{ group: "Mujer", name: "Vestido de lino", text: "Fresco para el verano", photo: 3 }, { group: "Mujer", name: "Bolso de esparto", text: "Hecho a mano" }, { group: "Hombre", name: "Camisa Oxford", text: "Algodón orgánico" }, { group: "Accesorios", name: "Sombrero de paja", text: "Para la feria" }] } },
  belleza: { sector_id: "beauty", colors: { primary: "#be185d", secondary: "#4a044e", accent: "#f9a8d4" }, content: { ...shared, tagline: "Tu momento de cuidarte", cta_label: "Pedir cita", business_type: "belleza", style: { mode: "warm", corners: "round", hero: "overlay", type: "modern" }, sections: ["services", "appointment", "about", "gallery"], catalog: [{ group: "", name: "Corte y peinado", text: "Asesoramiento de estilo incluido" }, { group: "", name: "Color y mechas", text: "Productos sin amoniaco" }, { group: "", name: "Manicura", text: "Semipermanente y tradicional" }, { group: "", name: "Tratamientos", text: "Hidratación y keratina" }, { group: "", name: "Novias", text: "Prueba previa incluida" }, { group: "", name: "Barbería", text: "Arreglo de barba con toalla caliente" }] } },
  taller: { sector_id: "automotive", colors: null, content: { ...shared, tagline: "Tu coche, en buenas manos", cta_label: "Pedir presupuesto", business_type: "taller", style: { mode: "light", corners: "sharp", hero: "banner", type: "modern" }, sections: ["services", "quote", "highlights"], palette: { primary: "#1d4ed8", secondary: "#0f172a", accent: "#facc15" }, catalog: [{ group: "", name: "Mecánica general", text: "Diagnosis y reparación" }, { group: "", name: "Neumáticos", text: "Montaje y equilibrado" }, { group: "", name: "ITV", text: "Pre-ITV y gestión" }] } },
} as const;

describe.skipIf(!dir)("preview picture", () => {
  it.each(Object.keys(cases) as Array<keyof typeof cases>)("renders a %s preview", async (kind) => {
    const sample = cases[kind];
    const photos = await Promise.all([["#6b4226", "#d9a441"], ["#1f2937", "#9ca3af"], ["#14532d", "#86efac"], ["#7c2d12", "#fdba74"], ["#1e3a8a", "#93c5fd"]].map(([a, b]) => photo(a, b)));
    const logo = `data:image/png;base64,${(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><circle cx="60" cy="60" r="50" fill="${sample.colors?.primary ?? "#1d4ed8"}"/><text x="125" y="75" font-size="40" fill="#222">LOGO</text></svg>`)).png().toBuffer()).toString("base64")}`;
    const response = renderPreviewPicture({
      company: { ...company, sector_id: sample.sector_id, sector: null },
      brand: { logo, photos: kind === "taller" ? photos.slice(0, 1) : photos, generatedCount: 0, colors: sample.colors },
      content: mockupContentSchema.parse({ ...sample.content, layout: "moderno" }),
      slug: "alboronia",
      credits: ["Ana G."],
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(response.status).toBe(200);
    writeFileSync(`${dir}/preview-${kind}.png`, bytes);
  }, 30_000);
});
