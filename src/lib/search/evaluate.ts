import type { ServiceId } from "@/lib/domain/services";
import type { ScoreFactor, Signal } from "@/lib/domain/signals";
import { computeScore } from "@/lib/scoring/score";
import { recommendServices } from "@/lib/scoring/recommend";
import type { ScoringWeights } from "@/lib/scoring/weights";
import type { WebsiteAnalysis } from "@/lib/sources/website-analysis";
import { phoneKey } from "./dedupe";

export type Confidence = "high" | "medium" | "low";

export type EvaluableCompany = {
  website: string | null;
  phone: string | null;
  email: string | null;
  socials: string[];
  signals: Signal[];
  unverified_fields: string[];
};

export type Evaluation = {
  score: number;
  score_factors: ScoreFactor[];
  confidence: Confidence;
  recommended_services: ServiceId[];
  recommendation_reason: string | null;
  possibly_inactive: boolean;
  verified: boolean;
};

export function computeConfidence(company: EvaluableCompany): Confidence {
  const websiteChecked = company.signals.some((signal) => signal.source === "website_check") ||
    (company.website !== null && !company.unverified_fields.includes("website"));
  const verifiedContacts = ["phone", "email"].filter(
    (field) => company[field as "phone" | "email"] && !company.unverified_fields.includes(field),
  ).length;
  const contacts = [company.phone, company.email, company.website].filter(Boolean).length;

  if (websiteChecked && verifiedContacts > 0) return "high";
  if (websiteChecked || contacts >= 2) return "medium";
  return "low";
}

export function evaluateCompany(company: EvaluableCompany, weights: ScoringWeights, offered: ServiceId[]): Evaluation {
  const { score, factors } = computeScore(company.signals, Boolean(company.website), weights);
  const recommendation = recommendServices(company.signals, offered);
  return {
    score,
    score_factors: factors,
    confidence: computeConfidence(company),
    recommended_services: recommendation.services,
    recommendation_reason: recommendation.reason,
    possibly_inactive: company.signals.some((signal) => signal.code === "possibly_inactive"),
    verified: company.unverified_fields.length === 0,
  };
}

/**
 * Merges the website analysis into the company: website signals replace previous website signals,
 * contact data published on the official website fills gaps and verifies matching OSM data.
 */
export function mergeWebsiteAnalysis<T extends EvaluableCompany>(company: T, analysis: WebsiteAnalysis): T {
  const signals = company.signals.filter((signal) => signal.source !== "website_check").concat(analysis.signals);
  let unverified = [...company.unverified_fields];
  let { email, phone } = company;

  if (analysis.reachable) {
    unverified = unverified.filter((field) => field !== "website");
    if (!email && analysis.emails[0]) {
      email = analysis.emails[0];
    } else if (email && analysis.emails.includes(email.toLowerCase())) {
      unverified = unverified.filter((field) => field !== "email");
    }
    const sitePhones = analysis.phones.map(phoneKey);
    if (!phone && analysis.phones[0]) {
      phone = analysis.phones[0];
    } else if (phone && sitePhones.includes(phoneKey(phone))) {
      unverified = unverified.filter((field) => field !== "phone");
    }
  }

  // Refresh the "contact available" fact with the final contact data.
  const contacts = [phone && "teléfono", email && "email", company.website && "web"].filter(Boolean);
  const withoutContact = signals.filter((signal) => signal.code !== "contact_available");
  if (contacts.length > 0) {
    withoutContact.push({
      code: "contact_available",
      label: "Contacto disponible",
      kind: "fact",
      evidence: `Datos de contacto publicados: ${contacts.join(", ")}.`,
      source: analysis.reachable ? "website_check" : "osm_overpass",
      strength: contacts.length >= 2 ? 1 : 0.6,
    });
  }

  return {
    ...company,
    email,
    phone,
    socials: [...new Set([...company.socials, ...analysis.socials])],
    signals: withoutContact,
    unverified_fields: unverified,
  };
}
