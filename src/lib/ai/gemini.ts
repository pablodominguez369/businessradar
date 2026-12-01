import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/auth";
import { cloudflareJson, cloudflareTextConfigured } from "./cloudflare-text";

/**
 * Google Gemini API (free tier) called from the server. The key never reaches the browser.
 * Free tier terms: content sent may be used by Google to improve its products, so only public
 * business data is sent (never CRM notes or contact history).
 * Docs: https://ai.google.dev/gemini-api/docs
 */
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const USAGE_SOURCE = "ai_gemini";

export function geminiConfig() {
  return {
    configured: Boolean(process.env.GEMINI_API_KEY) || cloudflareTextConfigured(),
    // Check the free models available to your key in Google AI Studio and override it if needed.
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    dailyLimit: Number(process.env.GEMINI_DAILY_LIMIT) || 200,
  };
}

export type GeminiImage = { mimeType: string; base64: string };

type GeminiResponse = {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
};

async function trackUsage() {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await admin.from("source_usage").select("requests").eq("source", USAGE_SOURCE).eq("day", today).maybeSingle();
  const used = data?.requests ?? 0;
  const { dailyLimit } = geminiConfig();
  if (used >= dailyLimit) {
    throw new HttpError(429, `Límite diario de IA alcanzado (${used} de ${dailyLimit}). Vuelve a intentarlo mañana.`);
  }
  await admin.from("source_usage").upsert({ source: USAGE_SOURCE, day: today, requests: used + 1 }, { onConflict: "source,day" });
}

const RETRYABLE = new Set([500, 502, 503, 504]);
const TOTAL_BUDGET_MS = 35_000;
const MAX_FALLBACKS = 3;

type ModelInfo = { name?: string; supportedGenerationMethods?: string[] };
let fallbackCache: { at: number; models: string[] } | null = null;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Rough version number used to try newer models first ("gemini-3.7-flash" -> 3.7). */
function modelVersion(name: string) {
  const match = name.match(/gemini-(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

/**
 * Text "flash" models this key can call, newest first, discovered with models.list
 * (https://ai.google.dev/api/models#method:-models.list) instead of hardcoding ids that
 * Google retires. Cached for an hour per server instance.
 */
async function fallbackModels(exclude: string): Promise<string[]> {
  if (fallbackCache && Date.now() - fallbackCache.at < 3_600_000) {
    return fallbackCache.models.filter((model) => model !== exclude);
  }
  try {
    const response = await fetch(`${ENDPOINT}?pageSize=200`, {
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!response.ok) return [];
    const data = (await response.json()) as { models?: ModelInfo[] };
    const models = (data.models ?? [])
      .filter((model) => model.supportedGenerationMethods?.includes("generateContent"))
      .map((model) => (model.name ?? "").replace(/^models\//, ""))
      .filter((name) => /^gemini-[\d.]+-flash(-lite)?$/.test(name))
      .sort((a, b) => modelVersion(b) - modelVersion(a) || a.length - b.length);
    fallbackCache = { at: Date.now(), models };
    return models.filter((model) => model !== exclude);
  } catch {
    return [];
  }
}

/** Sends a prompt (plus optional images) and returns the parsed JSON answer. */
export async function generateJson<T>(prompt: string, images: GeminiImage[] = [], temperature = 0.4): Promise<T> {
  const { configured, model } = geminiConfig();
  if (!configured) {
    throw new HttpError(503, "La IA no está configurada: falta la variable GEMINI_API_KEY en Vercel.");
  }
  await trackUsage();
  // Without a Gemini key, go straight to the Cloudflare fallback (text only).
  if (!process.env.GEMINI_API_KEY) {
    if (images.length) throw new HttpError(503, "Leer imágenes necesita GEMINI_API_KEY.");
    return cloudflareJson<T>(prompt, temperature);
  }

  const body = JSON.stringify({
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }, ...images.map((image) => ({ inline_data: { mime_type: image.mimeType, data: image.base64 } }))],
      },
    ],
    generationConfig: { temperature, responseMimeType: "application/json" },
  });

  // Configured model gets one retry; then up to MAX_FALLBACKS other models the key can use.
  const attempts = [model, model];
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  let overloaded = false;
  let notFoundMessage = "";
  let fallbacksLoaded = false;
  let lastDetail = "";

  for (let index = 0; index < attempts.length; index++) {
    if (index === 2 && !fallbacksLoaded) {
      fallbacksLoaded = true;
      attempts.push(...(await fallbackModels(model)).slice(0, MAX_FALLBACKS));
      if (attempts.length === 2) break;
    }
    const remaining = deadline - Date.now();
    if (remaining < 3_000) break;
    if (index > 0) await sleep(index === 1 ? 2_000 : 800);

    let response: Response;
    try {
      response = await fetch(`${ENDPOINT}/${encodeURIComponent(attempts[index])}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
        body,
        signal: AbortSignal.timeout(Math.min(remaining, 40_000)),
        cache: "no-store",
      });
    } catch {
      overloaded = true;
      lastDetail = `${attempts[index]}: sin respuesta a tiempo`;
      continue;
    }

    const data = (await response.json().catch(() => ({}))) as GeminiResponse;
    if (RETRYABLE.has(response.status)) {
      overloaded = true;
      lastDetail = `${attempts[index]}: HTTP ${response.status} ${data.error?.message ?? ""}`.trim();
      console.warn("[gemini] retryable error", lastDetail);
      continue;
    }
    if (response.status === 404) {
      notFoundMessage ||= data.error?.message ?? "HTTP 404";
      if (index === 0) index = 1; // no point retrying a model that does not exist
      continue;
    }
    if (response.status === 429) {
      // Free quota used up: Cloudflare can still answer text-only prompts.
      if (!images.length && cloudflareTextConfigured()) {
        console.warn("[gemini] quota reached, falling back to Cloudflare");
        return cloudflareJson<T>(prompt, temperature);
      }
      throw new HttpError(429, "Se ha alcanzado el límite gratuito de Gemini por minuto o por día. Espera un poco y reinténtalo.");
    }
    if (response.status === 400 || response.status === 403) {
      throw new HttpError(502, `Gemini rechazó la petición (${data.error?.message ?? `HTTP ${response.status}`}). Revisa GEMINI_API_KEY.`);
    }
    if (!response.ok) {
      throw new HttpError(502, `Gemini respondió HTTP ${response.status}.`);
    }
    if (data.promptFeedback?.blockReason) {
      throw new HttpError(502, `Gemini bloqueó la petición (${data.promptFeedback.blockReason}).`);
    }

    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();
    if (!text) throw new HttpError(502, "Gemini devolvió una respuesta vacía.");
    try {
      return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) as T;
    } catch {
      throw new HttpError(502, "Gemini devolvió un formato no válido. Inténtalo de nuevo.");
    }
  }

  // Gemini unavailable: fall back to Cloudflare Workers AI for text-only prompts.
  if (!images.length && cloudflareTextConfigured()) {
    console.warn("[gemini] falling back to Cloudflare", lastDetail || notFoundMessage);
    return cloudflareJson<T>(prompt, temperature, Math.max(15_000, deadline + 40_000 - Date.now()));
  }
  if (!overloaded && notFoundMessage) {
    throw new HttpError(502, `El modelo de Gemini no está disponible para tu clave (${notFoundMessage}). Revisa GEMINI_MODEL.`);
  }
  throw new HttpError(503, `Gemini no está disponible ahora mismo (${lastDetail || "sin detalle"}). Inténtalo de nuevo en unos minutos.`);
}
