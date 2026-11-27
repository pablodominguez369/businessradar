import { SERVICES, type ServiceId } from "@/lib/domain/services";
import type { ScoreFactor, Signal } from "@/lib/domain/signals";
import { CONFIDENCE_LABELS, STAGE_LABELS } from "@/lib/search/results";
import type { Tables } from "@/lib/supabase/database.types";

export const EXPORT_COLUMNS = [
  { key: "name", header: "Nombre", width: 32 },
  { key: "sector", header: "Sector", width: 22 },
  { key: "address", header: "Dirección", width: 30 },
  { key: "city", header: "Ciudad", width: 20 },
  { key: "province", header: "Provincia", width: 14 },
  { key: "lat", header: "Latitud", width: 11 },
  { key: "lng", header: "Longitud", width: 11 },
  { key: "phone", header: "Teléfono", width: 16 },
  { key: "email", header: "Email", width: 26 },
  { key: "website", header: "Web", width: 30 },
  { key: "socials", header: "Redes", width: 30 },
  { key: "score", header: "Puntuación", width: 11 },
  { key: "confidence", header: "Confianza", width: 11 },
  { key: "facts", header: "Hechos", width: 40 },
  { key: "inferences", header: "Indicios", width: 40 },
  { key: "services", header: "Servicio recomendado", width: 26 },
  { key: "stage", header: "Etapa", width: 12 },
  { key: "saved", header: "Guardado", width: 10 },
  { key: "verified", header: "Verificado", width: 10 },
  { key: "unverified", header: "Sin verificar", width: 18 },
  { key: "source", header: "Fuente principal", width: 16 },
  { key: "checkedAt", header: "Fecha de consulta", width: 18 },
] as const;

export type ExportRecord = Record<(typeof EXPORT_COLUMNS)[number]["key"], string | number | null>;

const FIELD_LABELS: Record<string, string> = { phone: "teléfono", email: "email", website: "web" };

export function toExportRecord(company: Tables<"companies">): ExportRecord {
  const signals = (company.signals as unknown as Signal[]) ?? [];
  return {
    name: company.name,
    sector: company.sector,
    address: company.address,
    city: company.city,
    province: company.province,
    lat: company.lat,
    lng: company.lng,
    phone: company.phone,
    email: company.email,
    website: company.website,
    socials: company.socials.join(" "),
    score: company.score,
    confidence: CONFIDENCE_LABELS[company.confidence],
    facts: signals.filter((signal) => signal.kind === "fact").map((signal) => signal.label).join("; "),
    inferences: signals.filter((signal) => signal.kind === "inference").map((signal) => signal.label).join("; "),
    services: (company.recommended_services as ServiceId[]).map((service) => SERVICES[service]?.short ?? service).join(", "),
    stage: STAGE_LABELS[company.stage],
    saved: company.is_saved ? "Sí" : "No",
    verified: company.verified ? "Sí" : "No",
    unverified: company.unverified_fields.map((field) => FIELD_LABELS[field] ?? field).join(", "),
    source: company.primary_source,
    checkedAt: company.checked_at.slice(0, 16).replace("T", " "),
  };
}

function csvCell(value: string | number | null) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // Prevent CSV/formula injection when the file is opened in a spreadsheet.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Semicolon-separated with BOM: opens correctly in Spanish-locale Excel. */
export function toCsv(records: ExportRecord[]) {
  const header = EXPORT_COLUMNS.map((column) => csvCell(column.header)).join(";");
  const lines = records.map((record) => EXPORT_COLUMNS.map((column) => csvCell(record[column.key])).join(";"));
  return `﻿${[header, ...lines].join("\r\n")}`;
}

/** Data for the PDF report (generated in the browser). */
export type ReportCompany = {
  id: string;
  name: string;
  sector: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  score: number;
  confidence: string;
  stage: string;
  services: string;
  reason: string | null;
  facts: string[];
  inferences: string[];
  factors: Array<{ label: string; points: number }>;
  unverified: string;
  checkedAt: string;
};

export function toReportCompany(company: Tables<"companies">): ReportCompany {
  const record = toExportRecord(company);
  const signals = (company.signals as unknown as Signal[]) ?? [];
  return {
    id: company.id,
    name: company.name,
    sector: company.sector,
    city: company.city,
    address: company.address,
    phone: company.phone,
    email: company.email,
    website: company.website,
    score: company.score,
    confidence: String(record.confidence),
    stage: String(record.stage),
    services: String(record.services),
    reason: company.recommendation_reason,
    facts: signals.filter((signal) => signal.kind === "fact").map((signal) => `${signal.label}: ${signal.evidence}`),
    inferences: signals.filter((signal) => signal.kind === "inference").map((signal) => `${signal.label}: ${signal.evidence}`),
    factors: ((company.score_factors as unknown as ScoreFactor[]) ?? []).map((factor) => ({ label: factor.label, points: factor.points })),
    unverified: String(record.unverified),
    checkedAt: String(record.checkedAt),
  };
}
