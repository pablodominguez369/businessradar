export const SCORING_FACTORS = {
  no_website: "Sin página web",
  outdated_website: "Web desactualizada",
  mobile_issues: "Problemas en móvil",
  no_https: "Sin HTTPS",
  maintenance_need: "Necesidad de mantenimiento",
  ecommerce_need: "Posible comercio electrónico",
  app_need: "Posible app web o móvil",
  process_improvement: "Procesos mejorables",
  growth_signals: "Señales de crecimiento",
  contact_available: "Contacto disponible",
} as const;

export type ScoringFactorId = keyof typeof SCORING_FACTORS;
export type ScoringWeights = Record<ScoringFactorId, number>;

export const DEFAULT_WEIGHTS: ScoringWeights = {
  no_website: 35,
  outdated_website: 20,
  mobile_issues: 20,
  no_https: 10,
  maintenance_need: 15,
  ecommerce_need: 10,
  app_need: 10,
  process_improvement: 5,
  growth_signals: 5,
  contact_available: 10,
};

/** Factors that only make sense when the company HAS a website. */
export const WEBSITE_QUALITY_FACTORS: ScoringFactorId[] = [
  "outdated_website",
  "mobile_issues",
  "no_https",
  "maintenance_need",
];

export function normalizeWeights(raw: unknown): ScoringWeights {
  const value = (raw ?? {}) as Partial<Record<string, unknown>>;
  const result = { ...DEFAULT_WEIGHTS };
  for (const key of Object.keys(DEFAULT_WEIGHTS) as ScoringFactorId[]) {
    const n = Number(value[key]);
    if (Number.isFinite(n) && n >= 0 && n <= 100) result[key] = n;
  }
  return result;
}
