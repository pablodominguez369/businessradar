import { SERVICES, type ServiceId } from "@/lib/domain/services";
import type { Signal } from "@/lib/domain/signals";

type Rule = { service: ServiceId; codes: Signal["code"][]; reason: (signal: Signal) => string };

const RULES: Rule[] = [
  {
    service: "web_development",
    codes: ["no_website"],
    reason: () => "No consta una web propia: una web o landing page le daría presencia y captación online.",
  },
  {
    service: "web_development",
    codes: ["ecommerce_need"],
    reason: () => "Por su actividad podría vender online y no se detecta tienda en su web.",
  },
  {
    service: "ui_ux_redesign",
    codes: ["outdated_website", "mobile_issues"],
    reason: (signal) => `Su web muestra señales de mejora de diseño o experiencia: ${signal.label.toLowerCase()}.`,
  },
  {
    service: "maintenance",
    codes: ["no_https", "maintenance_need", "website_unreachable"],
    reason: (signal) => `Su web necesita mantenimiento: ${signal.label.toLowerCase()}.`,
  },
  {
    service: "app_development",
    codes: ["app_need", "process_improvement"],
    reason: (signal) => `${signal.label}: una app o herramienta web podría automatizarlo.`,
  },
];

export type Recommendation = {
  services: ServiceId[];
  reason: string | null;
};

/** Recommends services from the signals, limited to the services the user offers in this search. */
export function recommendServices(signals: Signal[], offered: ServiceId[]): Recommendation {
  const scored = new Map<ServiceId, { strength: number; reason: string }>();

  for (const rule of RULES) {
    for (const signal of signals) {
      if (!rule.codes.includes(signal.code)) continue;
      const current = scored.get(rule.service);
      if (!current || signal.strength > current.strength) {
        scored.set(rule.service, { strength: signal.strength, reason: rule.reason(signal) });
      }
    }
  }

  const ranked = [...scored.entries()]
    .filter(([service]) => offered.includes(service))
    .sort((a, b) => b[1].strength - a[1].strength);

  if (ranked.length === 0) {
    return {
      services: [],
      reason: scored.size > 0 ? "Las señales detectadas no encajan con los servicios seleccionados en la búsqueda." : null,
    };
  }

  const [primaryService, primary] = ranked[0];
  const others = ranked.slice(1).map(([service]) => SERVICES[service].short);
  return {
    services: ranked.map(([service]) => service),
    reason: `${primary.reason}${others.length ? ` También encaja: ${others.join(", ")}.` : ""}`.replace(
      /^/,
      `${SERVICES[primaryService].label}. `,
    ),
  };
}
