/**
 * Optional local AI through Ollama, called FROM THE BROWSER (a Vercel server cannot reach the user's machine).
 * Requires Ollama running locally with the app origin allowed, e.g.:
 *   OLLAMA_ORIGINS="https://your-app.vercel.app,http://localhost:3000" ollama serve
 * Every caller must fall back to the rule-based templates when this fails.
 */
export type OllamaConfig = { enabled: boolean; url: string; model: string };

export function normalizeAiConfig(raw: unknown): OllamaConfig {
  const value = (raw ?? {}) as Record<string, unknown>;
  return {
    enabled: value.ollama_enabled === true,
    url: typeof value.ollama_url === "string" && value.ollama_url ? value.ollama_url : "http://localhost:11434",
    model: typeof value.ollama_model === "string" && value.ollama_model ? value.ollama_model : "llama3.1",
  };
}

export async function checkOllama(config: OllamaConfig): Promise<{ ok: true; models: string[] } | { ok: false; reason: string }> {
  try {
    const response = await fetch(`${config.url.replace(/\/$/, "")}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) return { ok: false, reason: `Ollama respondió HTTP ${response.status}` };
    const data = (await response.json()) as { models?: Array<{ name: string }> };
    const models = (data.models ?? []).map((model) => model.name);
    if (!models.some((name) => name === config.model || name.startsWith(`${config.model}:`))) {
      return { ok: false, reason: `El modelo "${config.model}" no está descargado (ollama pull ${config.model})` };
    }
    return { ok: true, models };
  } catch {
    return { ok: false, reason: "No se encuentra Ollama en este equipo o bloquea el origen de la app (OLLAMA_ORIGINS)" };
  }
}

export async function generateWithOllama(config: OllamaConfig, prompt: string): Promise<string> {
  const response = await fetch(`${config.url.replace(/\/$/, "")}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: config.model, prompt, stream: false, options: { temperature: 0.6 } }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) throw new Error(`Ollama respondió HTTP ${response.status}`);
  const data = (await response.json()) as { response?: string };
  const text = data.response?.trim();
  if (!text) throw new Error("Ollama devolvió una respuesta vacía");
  return text;
}

export function buildProposalPrompt(base: string, facts: string[], inferences: string[]) {
  return [
    "Eres un consultor que escribe emails comerciales en español de España, con tono profesional y cercano.",
    "Mejora el siguiente borrador manteniendo su estructura: necesidad detectada, servicio recomendado, beneficios concretos, idea inicial de solución y llamada a la acción.",
    "Reglas: no inventes datos del negocio. Presenta los indicios como impresiones (\"me ha parecido\"), nunca como hechos. Máximo 180 palabras. Devuelve solo el texto del email, sin asunto.",
    `Hechos comprobados: ${facts.join("; ") || "ninguno"}.`,
    `Indicios (no confirmados): ${inferences.join("; ") || "ninguno"}.`,
    "Borrador:",
    base,
  ].join("\n\n");
}
