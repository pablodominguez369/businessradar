import "server-only";

import { HttpError } from "@/lib/auth";

/**
 * Text fallback on Cloudflare Workers AI (same free daily allocation as the images).
 * Used only when Gemini is unavailable. Model page:
 * https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/
 * JSON mode: https://developers.cloudflare.com/workers-ai/features/json-mode/
 */
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export function cloudflareTextConfigured() {
  return Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_AI_TOKEN);
}

type RunResponse = {
  result?: { response?: unknown };
  success?: boolean;
  errors?: Array<{ message?: string }>;
};

async function run(prompt: string, temperature: number, jsonMode: boolean, timeoutMs: number) {
  return fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(process.env.CLOUDFLARE_ACCOUNT_ID!)}/ai/run/${MODEL}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_AI_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: "Respondes únicamente con un objeto JSON válido, sin texto adicional ni bloques de código." },
          { role: "user", content: prompt },
        ],
        temperature,
        max_tokens: 2048,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    },
  );
}

/** Extracts the first JSON object from a model answer (string or already-parsed object). */
export function parseJsonAnswer(answer: unknown): unknown {
  if (answer && typeof answer === "object") return answer;
  if (typeof answer !== "string") throw new Error("empty");
  const cleaned = answer.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("not json");
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

export async function cloudflareJson<T>(prompt: string, temperature: number, timeoutMs = 45_000): Promise<T> {
  let response: Response;
  try {
    response = await run(prompt, temperature, true, timeoutMs);
    // Retry without JSON mode if the model rejects response_format.
    if (response.status === 400) response = await run(prompt, temperature, false, timeoutMs);
  } catch {
    throw new HttpError(504, "La IA de respaldo (Cloudflare) no respondió a tiempo.");
  }
  const data = (await response.json().catch(() => ({}))) as RunResponse;
  if (response.status === 429) throw new HttpError(429, "Se ha agotado el cupo gratuito diario de Cloudflare.");
  if (!response.ok || data.success === false) {
    throw new HttpError(502, `La IA de respaldo (Cloudflare) falló: ${data.errors?.[0]?.message ?? `HTTP ${response.status}`}.`);
  }
  try {
    return parseJsonAnswer(data.result?.response) as T;
  } catch {
    throw new HttpError(502, "La IA de respaldo devolvió un formato no válido. Inténtalo de nuevo.");
  }
}
