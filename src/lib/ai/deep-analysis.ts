import "server-only";

import { SECTOR_BY_ID } from "@/lib/domain/sectors";
import { SERVICES } from "@/lib/domain/services";
import type { Signal } from "@/lib/domain/signals";
import { fetchWebsite } from "@/lib/sources/website-check";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { generateJson, geminiConfig } from "./gemini";
import { pageDigest } from "./page-digest";
import { deepAnalysisSchema, unwrapAnswer, type DeepAnalysis } from "./schemas";
import { HttpError } from "@/lib/auth";

type Admin = ReturnType<typeof createAdminClient>;

/** Public business data only: CRM notes, stages and contact history are never sent to the AI. */
export async function runDeepAnalysis(admin: Admin, company: Tables<"companies">): Promise<DeepAnalysis> {
  const signals = ((company.signals as unknown as Signal[]) ?? []).map((signal) => ({
    señal: signal.label,
    tipo: signal.kind === "fact" ? "hecho comprobado" : "indicio",
    evidencia: signal.evidence,
  }));

  let website: ReturnType<typeof pageDigest> | null = null;
  if (company.website) {
    const page = await fetchWebsite(company.website);
    if (page.ok) website = pageDigest(page.html);
  }

  const services = Object.entries(SERVICES).map(([id, service]) => `${id}: ${service.label}`);
  const business = {
    nombre: company.name,
    sector: company.sector,
    tipo_de_negocio: company.sector_id ? SECTOR_BY_ID[company.sector_id]?.label : null,
    localidad: company.city ?? company.province,
    direccion: company.address,
    web: company.website,
    redes_sociales: company.socials,
    tiene_telefono: Boolean(company.phone),
    tiene_email: Boolean(company.email),
    señales_detectadas: signals,
    contenido_de_su_web: website ?? "No tiene web conocida o no se pudo abrir.",
  };

  const prompt = [
    "Eres consultor de presencia digital para pequeños negocios en España. Analiza este negocio para un desarrollador web freelance que quiere ofrecerle sus servicios.",
    "Reglas estrictas:",
    "- Usa solo los datos proporcionados. No inventes cifras, reseñas, premios, años ni datos de contacto.",
    "- Distingue lo comprobado (\"hecho\") de lo que deduces (\"indicio\").",
    "- Si faltan datos, dilo y baja la confianza.",
    "- Escribe en español de España, claro y concreto.",
    `Servicios que ofrece el desarrollador (usa exactamente estos ids): ${services.join("; ")}.`,
    "Devuelve SOLO un JSON con esta forma:",
    '{"summary":"2-4 frases","digital_presence":"cómo está hoy su presencia online","problems":[{"title":"","detail":"","kind":"hecho|indicio"}],"opportunities":[{"service":"id","reason":"","priority":"alta|media|baja"}],"sales_arguments":["argumentos concretos para este negocio"],"opening_line":"primera frase para un email, personalizada y sin exagerar","questions":["preguntas para la primera llamada"],"confidence":"alta|media|baja"}',
    "Datos del negocio:",
    JSON.stringify(business, null, 2),
  ].join("\n");

  const raw = await generateJson<unknown>(prompt);
  const parsed = deepAnalysisSchema.safeParse(unwrapAnswer(raw, "summary"));
  if (!parsed.success) console.warn("[ai] invalid analysis", JSON.stringify(raw).slice(0, 500));
  if (!parsed.success) throw new HttpError(502, "La IA devolvió un análisis incompleto. Inténtalo de nuevo.");

  const analysis: DeepAnalysis = {
    ...parsed.data,
    model: geminiConfig().model,
    generatedAt: new Date().toISOString(),
    websiteRead: Boolean(website),
  };
  const { error } = await admin
    .from("companies")
    .update({ ai_analysis: analysis as unknown as Json, ai_analyzed_at: analysis.generatedAt })
    .eq("id", company.id);
  if (error) throw error;
  return analysis;
}
