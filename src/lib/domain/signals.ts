/** Opportunity types the app detects (brief section 6). */
export const OPPORTUNITY_TYPES = {
  no_website: "Sin página web",
  outdated_website: "Web desactualizada o con diseño deficiente",
  mobile_issues: "Errores visibles o problemas en móvil",
  no_https: "Web sin HTTPS",
  ecommerce_need: "Posible necesidad de comercio electrónico",
  app_need: "Posible necesidad de app web o móvil",
  process_improvement: "Procesos mejorables con una solución digital",
  maintenance_need: "Necesidad de mantenimiento o mejoras",
  growth_signals: "Empresa en crecimiento",
} as const;

export type OpportunityType = keyof typeof OPPORTUNITY_TYPES;
export const OPPORTUNITY_TYPE_IDS = Object.keys(OPPORTUNITY_TYPES) as OpportunityType[];

/**
 * A detected signal. `kind` separates verified facts ("fact") from deductions ("inference"),
 * so the UI never presents an inference as confirmed.
 */
export type Signal = {
  code: OpportunityType | "possibly_inactive" | "contact_available" | "website_unreachable";
  label: string;
  kind: "fact" | "inference";
  evidence: string;
  source: string;
  /** 0..1 how strongly this signal supports the opportunity */
  strength: number;
};

export type ScoreFactor = {
  code: string;
  label: string;
  weight: number;
  strength: number;
  points: number;
  kind: "fact" | "inference";
};
