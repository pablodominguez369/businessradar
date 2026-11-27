import { SERVICES, type ServiceId } from "@/lib/domain/services";
import type { Signal } from "@/lib/domain/signals";

export type ProposalInput = {
  companyName: string;
  sector: string | null;
  city: string | null;
  signals: Signal[];
  service: ServiceId | null;
  senderName?: string | null;
};

const BENEFITS: Record<ServiceId, string[]> = {
  web_development: [
    "Aparecer cuando sus clientes le buscan en Google y en el móvil",
    "Mostrar servicios, horarios y forma de contacto en un solo lugar",
    "Recibir consultas y reservas también fuera del horario de apertura",
  ],
  app_development: [
    "Automatizar reservas, citas o pedidos y reducir llamadas",
    "Tener a sus clientes informados con avisos y recordatorios",
    "Ahorrar tiempo de gestión diaria con una herramienta a medida",
  ],
  ui_ux_redesign: [
    "Una web clara y moderna que transmita la calidad de su negocio",
    "Que se vea y funcione bien en móviles, donde llegan la mayoría de visitas",
    "Convertir más visitas en llamadas, reservas o ventas",
  ],
  maintenance: [
    "Web segura (HTTPS) y sin avisos de \"sitio no seguro\"",
    "Copias de seguridad, actualizaciones y corrección de errores",
    "Tranquilidad: alguien se ocupa de que su web funcione siempre",
  ],
};

const SOLUTION_IDEAS: Record<ServiceId, string> = {
  web_development:
    "Una web sencilla y rápida, adaptada al móvil, con sus servicios, ubicación, horarios y un botón directo para llamar o escribir.",
  app_development:
    "Una pequeña aplicación web para gestionar reservas o citas online, con confirmaciones automáticas y un panel fácil de usar.",
  ui_ux_redesign:
    "Un rediseño de la web actual centrado en el móvil, con una estructura más clara y llamadas a la acción visibles.",
  maintenance:
    "Un plan de mantenimiento mensual: certificado HTTPS, actualizaciones, copias de seguridad y revisión de errores.",
};

const NEED_PHRASES: Partial<Record<Signal["code"], string>> = {
  no_website: "no tiene una página web propia",
  outdated_website: "su web lleva tiempo sin actualizarse",
  mobile_issues: "su web no se adapta bien al móvil",
  no_https: "su web no usa conexión segura (HTTPS)",
  maintenance_need: "su web da errores o necesita mantenimiento",
  website_unreachable: "su web no carga",
  ecommerce_need: "todavía no vende online",
  app_need: "podría ahorrar tiempo con una herramienta de reservas o gestión",
  process_improvement: "no ofrece reservas o citas online",
  growth_signals: "es un negocio reciente con ganas de crecer",
};

function phrases(signals: Signal[]) {
  return [...new Set(signals.map((signal) => NEED_PHRASES[signal.code]).filter((phrase): phrase is string => Boolean(phrase)))];
}

function describeNeed(signals: Signal[]): string {
  const facts = phrases(signals.filter((signal) => signal.kind === "fact")).slice(0, 2);
  const hints = phrases(signals.filter((signal) => signal.kind === "inference")).filter((phrase) => !facts.includes(phrase)).slice(0, 2);
  if (facts.length === 0 && hints.length === 0) {
    return "creo que hay margen para sacar más partido a su presencia online";
  }
  const parts: string[] = [];
  if (facts.length) parts.push(`he comprobado que ${facts.join(" y que ")}`);
  if (hints.length) parts.push(`me ha parecido que ${hints.join(" y que ")}`);
  return parts.join(", y ");
}

/**
 * Rule-based proposal used when no local AI is available (and as the base prompt for it).
 * Inferences are worded as impressions, never as confirmed facts.
 */
export function buildProposal(input: ProposalInput): { subject: string; body: string } {
  const service = input.service ?? "web_development";
  const serviceLabel = SERVICES[service].label;
  const where = input.city ? ` en ${input.city}` : "";

  const subject = `Una idea para ${input.companyName}`;
  const body = [
    `Hola, equipo de ${input.companyName}:`,
    "",
    `Me dedico a ayudar a negocios${where} a mejorar su presencia digital. Mirando la información pública de ${input.companyName}, ${describeNeed(input.signals)}.`,
    "",
    `Por eso creo que les podría ayudar con: ${serviceLabel.toLowerCase()}.`,
    "",
    "Lo que ganarían:",
    ...BENEFITS[service].map((benefit) => `• ${benefit}`),
    "",
    `Idea inicial: ${SOLUTION_IDEAS[service]}`,
    "",
    "¿Les parece si hablamos 15 minutos esta semana y les cuento cómo lo haría, sin compromiso?",
    "",
    "Un saludo,",
    input.senderName ?? "",
  ]
    .join("\n")
    .trimEnd();

  return { subject, body };
}

export function mailtoHref(to: string | null, subject: string, body: string) {
  const params = new URLSearchParams({ subject, body });
  // URLSearchParams encodes spaces as "+", which some mail clients show literally.
  return `mailto:${to ? encodeURIComponent(to) : ""}?${params.toString().replace(/\+/g, "%20")}`;
}
