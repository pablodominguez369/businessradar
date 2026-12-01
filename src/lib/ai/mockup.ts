import "server-only";

import { HttpError } from "@/lib/auth";
import { extractBrand, googlePhotoCount, saveBrand, saveGeneratedImages } from "@/lib/brand/service";
import { normalizeBrand } from "@/lib/brand/types";
import { SECTOR_BY_ID } from "@/lib/domain/sectors";
import type { Signal } from "@/lib/domain/signals";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { generateJson, geminiConfig } from "./gemini";
import { generateImages, imageGenConfig } from "./images";
import { mockupContentSchema, unwrapAnswer, type DeepAnalysis, type StoredMockup } from "./schemas";

type Admin = ReturnType<typeof createAdminClient>;

/** Writes the texts of the website mockup. The layout is the app's own template, never AI-written HTML. */
export async function generateMockup(admin: Admin, company: Tables<"companies">): Promise<StoredMockup> {
  let brand = normalizeBrand(company.brand);
  if (!brand.extractedAt) {
    brand = await extractBrand(admin, company);
    await saveBrand(admin, company.id, brand);
  }
  const analysis = company.ai_analysis as unknown as DeepAnalysis | null;
  const traits = company.sector_id ? SECTOR_BY_ID[company.sector_id]?.traits ?? [] : [];

  const prompt = [
    "Eres redactor web. Escribe los textos de una página web de una sola página para este negocio, como propuesta de rediseño.",
    "Reglas estrictas: no inventes precios, premios, reseñas, años de experiencia, platos concretos ni datos de contacto. Si no sabes algo, escribe en términos generales pero cercanos. Español de España.",
    `Necesidades típicas del sector: ${traits.join(", ") || "presencia local"} (bookings = reservas, appointments = citas, ecommerce = venta online, catalog = catálogo, local_seo = que le encuentren en su zona).`,
    "Devuelve SOLO un JSON: {\"tagline\":\"máx. 8 palabras\",\"hero_text\":\"1-2 frases\",\"about\":\"2-3 frases\",\"highlights\":[{\"title\":\"\",\"text\":\"\"}] (3 o 4),\"cta_label\":\"2-3 palabras (por ejemplo Reservar mesa, Pedir cita)\",\"cta_hint\":\"frase corta bajo el botón\",\"image_prompts\":[4 prompts EN INGLÉS para generar fotos realistas para esta web: 1) foto de portada del local o ambiente, 2) detalle de su producto o servicio, 3) y 4) otras escenas típicas de este tipo de negocio en " + (company.city ?? "Andalucía") + ". Estilo fotografía profesional, luz natural, sin texto, sin logotipos, sin rótulos, sin caras en primer plano. Describe escenas concretas de ESTE negocio (tipo, ambiente, ciudad, estilo), no genéricas],\"layout\":\"elegante|moderno|calido|minimal (elegante = alta gama, oscuro y sobrio; moderno = colores vivos y bloques; calido = cercano, tradicional, familiar; minimal = limpio y luminoso)\",\"palette\":{\"primary\":\"#RRGGBB\",\"secondary\":\"#RRGGBB\",\"accent\":\"#RRGGBB\"} (colores que encajen con el negocio; se usan solo si no tiene colores propios)}",
    "Datos:",
    JSON.stringify(
      {
        nombre: company.name,
        sector: company.sector,
        localidad: company.city ?? company.province,
        estilo_visual: brand.mood,
        resumen_del_analisis: analysis?.summary ?? null,
        señales: ((company.signals as unknown as Signal[]) ?? []).map((signal) => signal.label),
      },
      null,
      2,
    ),
  ].join("\n");

  const parsed = mockupContentSchema.safeParse(unwrapAnswer(await generateJson<unknown>(prompt, [], 0.7), "tagline"));
  if (!parsed.success) throw new HttpError(502, "La IA devolvió textos incompletos. Inténtalo de nuevo.");

  // The business's own photos come first; generated images only fill the gaps (hero, about, gallery).
  const realPhotos = brand.photos.length + (brand.photos.length < 4 ? await googlePhotoCount(admin, company, brand).catch(() => 0) : 0);
  const wanted = Math.max(0, 4 - realPhotos);
  if (wanted > 0 && imageGenConfig().configured && parsed.data.image_prompts.length) {
    const images = await generateImages(parsed.data.image_prompts.slice(0, wanted));
    if (images.length) brand = await saveGeneratedImages(admin, company.id, brand, images);
  }

  const mockup: StoredMockup = { content: parsed.data, model: geminiConfig().model, generatedAt: new Date().toISOString() };
  const { error } = await admin
    .from("companies")
    .update({ mockup: mockup as unknown as Json, mockup_at: mockup.generatedAt })
    .eq("id", company.id);
  if (error) throw error;
  return mockup;
}
