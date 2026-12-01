import "server-only";

import { HttpError } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Image generation with Cloudflare Workers AI (FLUX.1 schnell), free daily allocation
 * (10,000 neurons/day, roughly 200 images of this size). Called only from the server.
 * Docs: https://developers.cloudflare.com/workers-ai/models/flux-1-schnell
 */
const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const USAGE_SOURCE = "ai_images";

export function imageGenConfig() {
  return {
    configured: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_AI_TOKEN),
    dailyLimit: Number(process.env.AI_IMAGES_DAILY_LIMIT) || 120,
  };
}

async function reserve(count: number) {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await admin.from("source_usage").select("requests").eq("source", USAGE_SOURCE).eq("day", today).maybeSingle();
  const used = data?.requests ?? 0;
  const { dailyLimit } = imageGenConfig();
  const allowed = Math.max(0, Math.min(count, dailyLimit - used));
  if (allowed > 0) {
    await admin.from("source_usage").upsert({ source: USAGE_SOURCE, day: today, requests: used + allowed }, { onConflict: "source,day" });
  }
  return allowed;
}

async function generateOne(prompt: string, seed: number): Promise<Uint8Array> {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(process.env.CLOUDFLARE_ACCOUNT_ID!)}/ai/run/${MODEL}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_AI_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 6, seed }),
      signal: AbortSignal.timeout(40_000),
      cache: "no-store",
    },
  );
  const data = (await response.json().catch(() => ({}))) as {
    result?: { image?: string };
    image?: string;
    errors?: Array<{ message?: string }>;
  };
  if (response.status === 429) throw new HttpError(429, "Se ha agotado el cupo gratuito de imágenes de hoy (Cloudflare).");
  if (!response.ok) {
    throw new HttpError(502, `El generador de imágenes falló (${data.errors?.[0]?.message ?? `HTTP ${response.status}`}).`);
  }
  const base64 = data.result?.image ?? data.image;
  if (!base64) throw new HttpError(502, "El generador de imágenes devolvió una respuesta vacía.");
  return new Uint8Array(Buffer.from(base64, "base64"));
}

/** Generates up to `prompts.length` images (within the daily limit). Failed images are skipped. */
export async function generateImages(prompts: string[]): Promise<Uint8Array[]> {
  if (!imageGenConfig().configured || prompts.length === 0) return [];
  const allowed = await reserve(prompts.length);
  const results = await Promise.allSettled(
    prompts.slice(0, allowed).map((prompt, index) => generateOne(prompt, 1000 + index * 7919 + Math.floor(Math.random() * 1000))),
  );
  return results.filter((result): result is PromiseFulfilledResult<Uint8Array> => result.status === "fulfilled").map((result) => result.value);
}
