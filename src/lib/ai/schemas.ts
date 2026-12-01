import { z } from "zod";

import { SERVICE_IDS, type ServiceId } from "@/lib/domain/services";

const text = (max: number) => z.string().trim().transform((value) => value.slice(0, max));

export const deepAnalysisSchema = z.object({
  summary: text(1200),
  digital_presence: text(1200).catch(""),
  problems: z
    .array(z.object({ title: text(160), detail: text(600), kind: z.enum(["hecho", "indicio"]).catch("indicio") }))
    .catch([])
    .transform((items) => items.slice(0, 8)),
  opportunities: z
    .array(z.object({ service: z.string(), reason: text(600), priority: z.enum(["alta", "media", "baja"]).catch("media") }))
    .catch([])
    .transform((items) =>
      items.filter((item): item is typeof item & { service: ServiceId } => (SERVICE_IDS as string[]).includes(item.service)).slice(0, 6),
    ),
  sales_arguments: z.array(text(400)).catch([]).transform((items) => items.slice(0, 6)),
  opening_line: text(400).catch(""),
  questions: z.array(text(300)).catch([]).transform((items) => items.slice(0, 6)),
  confidence: z.enum(["alta", "media", "baja"]).catch("media"),
});

export type DeepAnalysis = z.infer<typeof deepAnalysisSchema> & { model: string; generatedAt: string; websiteRead: boolean };

export const mockupContentSchema = z.object({
  tagline: text(120),
  hero_text: text(300),
  about: text(900),
  highlights: z
    .array(z.object({ title: text(60), text: text(240) }))
    .catch([])
    .transform((items) => items.slice(0, 6)),
  cta_label: text(30).catch("Contactar"),
  cta_hint: text(140).catch(""),
  /** English prompts for the image generator: realistic photos of this kind of business, no text or logos. */
  image_prompts: z
    .array(text(400))
    .catch([])
    .transform((items) => items.filter(Boolean).slice(0, 4)),
});

export type MockupContent = z.infer<typeof mockupContentSchema>;
export type StoredMockup = { content: MockupContent; model: string; generatedAt: string };
