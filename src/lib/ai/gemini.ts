import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/auth";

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
    configured: Boolean(process.env.GEMINI_API_KEY),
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

// Tried in order when the configured model is overloaded (HTTP 500/503) or unavailable (404).
// Model pages: https://ai.google.dev/gemini-api/docs/models
const FALLBACK_MODELS = ["gemini-3.7-flash", "gemini-3.6-flash", "gemini-2.5-flash"];
const RETRYABLE = new Set([500, 502, 503, 504]);
const TOTAL_BUDGET_MS = 45_000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Sends a prompt (plus optional images) and returns the parsed JSON answer. */
export async function generateJson<T>(prompt: string, images: GeminiImage[] = [], temperature = 0.4): Promise<T> {
  const { configured, model } = geminiConfig();
  if (!configured) {
    throw new HttpError(503, "La IA no está configurada: falta la variable GEMINI_API_KEY en Vercel.");
  }
  await trackUsage();

  const body = JSON.stringify({
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }, ...images.map((image) => ({ inline_data: { mime_type: image.mimeType, data: image.base64 } }))],
      },
    ],
    generationConfig: { temperature, responseMimeType: "application/json" },
  });

  const models = [model, ...FALLBACK_MODELS.filter((candidate) => candidate !== model)];
  // Configured model gets one retry; fallbacks get a single attempt each.
  const attempts = [model, ...models];
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  let lastStatus = 0;
  let lastMessage = "";

  for (let index = 0; index < attempts.length; index++) {
    const remaining = deadline - Date.now();
    if (remaining < 3_000) break;
    if (index > 0) await sleep(800);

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
      lastStatus = 504;
      continue;
    }

    const data = (await response.json().catch(() => ({}))) as GeminiResponse;
    if (RETRYABLE.has(response.status) || response.status === 404) {
      lastStatus = response.status;
      lastMessage = data.error?.message ?? "";
      continue;
    }
    if (response.status === 429) {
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

  if (lastStatus === 404) {
    throw new HttpError(502, `Ningún modelo de Gemini está disponible para tu clave (${lastMessage || "HTTP 404"}). Revisa GEMINI_MODEL.`);
  }
  throw new HttpError(503, "Los servidores gratuitos de Gemini están saturados ahora mismo. Inténtalo de nuevo en un par de minutos.");
}
