import "server-only";

import { HttpError } from "@/lib/auth";
import { extractBrand, realPhotoPool, saveBrand, saveGeneratedImages } from "@/lib/brand/service";
import { prepareImage } from "@/lib/brand/image-tools";
import { normalizeBrand, type BrandImage } from "@/lib/brand/types";
import { SECTOR_BY_ID } from "@/lib/domain/sectors";
import type { Signal } from "@/lib/domain/signals";
import { fetchPublicImage, fetchWebsite } from "@/lib/sources/website-check";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { generateJson, geminiConfig, type GeminiImage } from "./gemini";
import { generateImages, imageGenConfig } from "./images";
import { pageDigest } from "./page-digest";
import { BUSINESS_TYPES, MOCKUP_SECTIONS, mockupContentSchema, unwrapAnswer, type DeepAnalysis, type StoredMockup } from "./schemas";

type Admin = ReturnType<typeof createAdminClient>;

/** Photos needed for a rich page (hero, about, gallery or product cards). */
const WANTED_PHOTOS = 5;

async function logoForAi(admin: Admin, logo: BrandImage | null): Promise<GeminiImage | null> {
  if (!logo) return null;
  let bytes: Uint8Array | null = null;
  if (logo.kind === "url") {
    const result = await fetchPublicImage(logo.url, 1_500_000);
    bytes = result.ok ? result.bytes : null;
  } else {
    const { data } = await admin.storage.from("brand-assets").download(logo.path);
    bytes = data ? new Uint8Array(await data.arrayBuffer()) : null;
  }
  const prepared = bytes ? await prepareImage(bytes, { maxWidth: 512, minSide: 16 }) : null;
  return prepared ? { mimeType: prepared.mimeType, base64: Buffer.from(prepared.bytes).toString("base64") } : null;
}

/**
 * Designs the website preview for this one business: the AI looks at its logo and real photos and
 * reads its website, then picks the blocks, their order, the style, the hero photo and writes the
 * texts. The page itself is drawn by the app's renderer, never from AI-written HTML.
 */
export async function generateMockup(admin: Admin, company: Tables<"companies">): Promise<StoredMockup> {
  let brand = normalizeBrand(company.brand);
  if (!brand.extractedAt) {
    brand = await extractBrand(admin, company);
    await saveBrand(admin, company.id, brand);
  }
  const analysis = company.ai_analysis as unknown as DeepAnalysis | null;
  const sector = company.sector_id ? SECTOR_BY_ID[company.sector_id] : null;

  const [photos, logo, website] = await Promise.all([
    realPhotoPool(admin, company, brand).catch(() => []),
    logoForAi(admin, brand.logo).catch(() => null),
    company.website
      ? fetchWebsite(company.website)
          .then((page) => (page.ok ? pageDigest(page.html, 3000) : null))
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  // Vision needs Gemini; the Cloudflare fallback is text only, so photos are described by number only.
  const canSee = Boolean(process.env.GEMINI_API_KEY);
  const images: GeminiImage[] = canSee
    ? [
        ...(logo ? [logo] : []),
        ...photos.map((photo) => ({ mimeType: photo.mimeType, base64: Buffer.from(photo.bytes).toString("base64") })),
      ]
    : [];
  const imageGuide = !canSee
    ? `No puedes ver las imágenes. Hay ${photos.length} fotos reales numeradas del 1 al ${photos.length}; repártelas en orden.`
    : [
        logo ? "La PRIMERA imagen adjunta es su logo." : "No tiene logo.",
        photos.length
          ? `Después van ${photos.length} fotos reales del negocio, numeradas del 1 al ${photos.length} en el orden adjunto${logo ? " (sin contar el logo)" : ""}.`
          : "No hay fotos reales.",
      ].join(" ");

  const prompt = [
    "Eres director de arte y redactor web. Diseña la web ideal de ESTE negocio concreto como propuesta de rediseño, a partir de su logo, sus fotos reales y lo que dice su web. Nada de plantilla genérica: el estilo, las secciones y los textos tienen que salir de lo que ves y lees.",
    imageGuide,
    "Cómo decidir:",
    "- Mira las fotos: elige como portada (photos.hero) la más atractiva y horizontal, que muestre el local, el producto estrella o el ambiente; descarta fotos borrosas, capturas de pantalla, carteles con mucho texto o fotos de personas en primer plano. Usa las demás en about, gallery y en catalog[].photo cuando una foto muestre ese plato, producto, servicio o habitación.",
    "- Estilo (style): mode dark si el logo o las fotos son de alta gama, nocturnas o elegantes; warm si es tradicional, familiar o rústico; light si es limpio, moderno o sanitario. corners sharp = sobrio/clásico, round = cercano/juvenil. hero overlay = foto a pantalla completa, split = texto y foto en dos mitades, banner = titular grande y foto debajo, centered = titular centrado sobre la foto. type classic = serio y espaciado, bold = titulares grandes y colores vivos.",
    "- Secciones (sections, en orden, 4 a 6, sin repetir) entre: about, menu (carta), booking (reservar mesa), products (tienda con carrito), services (lista de servicios), appointment (pedir cita con calendario), rooms (habitaciones), quote (pedir presupuesto), highlights (puntos fuertes), gallery. Elige según el negocio: restaurante o bar → menu + booking; tienda o bodega → products; peluquería, clínica, gimnasio → services + appointment; alojamiento → rooms + booking; oficios, talleres y profesionales → services + quote.",
    "- catalog: 4 a 8 elementos para la sección principal (platos, productos, servicios o habitaciones), con group (categoría corta, p. ej. Entrantes o Vinos), name y text de una frase. Si su web nombra platos, productos o servicios reales, úsalos tal cual; si no, pon elementos típicos y verosímiles de este tipo de negocio en su ciudad. catalog_title: título de esa sección (p. ej. Nuestra carta, Tienda online, Servicios, Habitaciones).",
    "Reglas estrictas: no inventes precios, premios, reseñas, años de experiencia ni datos de contacto. Español de España, tono acorde al negocio.",
    `Devuelve SOLO un JSON: {"business_type":"${BUSINESS_TYPES.join("|")}","style":{"mode":"light|dark|warm","corners":"sharp|soft|round","hero":"overlay|split|banner|centered","type":"classic|modern|bold"},"sections":[${MOCKUP_SECTIONS.map((id) => `"${id}"`).join("|")}],"photos":{"hero":número o null,"about":número o null,"gallery":[números]},"tagline":"máx. 8 palabras","hero_text":"1-2 frases","about":"2-3 frases","highlights":[{"title":"","text":""}] (3),"catalog_title":"","catalog":[{"group":"","name":"","text":"","photo":número o null}],"cta_label":"2-3 palabras (Reservar mesa, Pedir cita, Comprar ahora…)","cta_hint":"frase corta bajo el botón","palette":{"primary":"#RRGGBB","secondary":"#RRGGBB","accent":"#RRGGBB"} (solo se usa si no tiene colores propios; sácala del logo o las fotos),"design_notes":"1-2 frases: por qué este estilo, esta portada y estas secciones","image_prompts":[hasta 4 prompts EN INGLÉS para fotos realistas que falten (portada, producto, ambiente) de este negocio en ${company.city ?? "Andalucía"}; fotografía profesional, luz natural, sin texto, sin logotipos, sin caras en primer plano]}`,
    "Datos del negocio:",
    JSON.stringify(
      {
        nombre: company.name,
        categoria: company.sector,
        sector: sector?.label ?? null,
        localidad: company.city ?? company.province,
        colores_de_marca: brand.colors,
        estilo_visual_del_logo: brand.mood,
        resumen_del_analisis: analysis?.summary ?? null,
        señales: ((company.signals as unknown as Signal[]) ?? []).map((signal) => signal.label),
        su_web: website ? { titulo: website.title, descripcion: website.description, encabezados: website.headings, texto: website.body } : null,
      },
      null,
      2,
    ),
  ].join("\n");

  const parsed = mockupContentSchema.safeParse(unwrapAnswer(await generateJson<unknown>(prompt, images, 0.6), "tagline"));
  if (!parsed.success) throw new HttpError(502, "La IA devolvió textos incompletos. Inténtalo de nuevo.");
  const content = parsed.data;
  // Photo numbers outside the real set are dropped (the renderer falls back to the next free photo).
  const valid = (index: number | null | undefined) => (index && index <= photos.length ? index : null);
  if (content.photos) {
    content.photos = { hero: valid(content.photos.hero), about: valid(content.photos.about), gallery: content.photos.gallery.filter((index) => valid(index)) };
  }
  content.catalog = (content.catalog ?? []).map((item) => ({ ...item, photo: valid(item.photo) }));

  // Real photos first; generated images only fill the gaps.
  const wanted = Math.max(0, WANTED_PHOTOS - photos.length);
  if (wanted > 0 && imageGenConfig().configured && content.image_prompts.length) {
    const generated = await generateImages(content.image_prompts.slice(0, wanted));
    if (generated.length) brand = await saveGeneratedImages(admin, company.id, brand, generated);
  }

  const mockup: StoredMockup = { content, model: geminiConfig().model, generatedAt: new Date().toISOString() };
  const { error } = await admin
    .from("companies")
    .update({ mockup: mockup as unknown as Json, mockup_at: mockup.generatedAt })
    .eq("id", company.id);
  if (error) throw error;
  return mockup;
}
