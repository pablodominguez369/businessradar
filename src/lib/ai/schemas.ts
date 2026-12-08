import { z } from "zod";

import { SERVICE_IDS, type ServiceId } from "@/lib/domain/services";

const text = (max: number) => z.string().trim().transform((value) => value.slice(0, max));

/** Any scalar coerced to a trimmed string; used where models sometimes return numbers or null. */
const looseText = (max: number) =>
  z.preprocess((value) => (value == null ? "" : typeof value === "object" ? "" : String(value)), text(max)).catch("");

/** Enum that tolerates case and surrounding spaces ("Alta" -> "alta"). */
function looseEnum<const T extends readonly [string, ...string[]]>(values: T, fallback: T[number]) {
  return z.preprocess((value) => (typeof value === "string" ? value.trim().toLowerCase() : value), z.enum(values)).catch(fallback);
}

/** Lenient array: drops invalid items instead of failing the whole list. */
function looseArray<T extends z.ZodTypeAny>(item: T, max: number) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((items) =>
      items.flatMap((value) => {
        const parsed = item.safeParse(value);
        return parsed.success ? [parsed.data as z.infer<T>] : [];
      }).slice(0, max),
    );
}

/** Some models wrap the answer ({"analysis": {...}}) or send it as a JSON string. Unwrap that. */
export function unwrapAnswer(raw: unknown, expectedKey: string): unknown {
  let value = raw;
  for (let depth = 0; depth < 3; depth++) {
    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
        continue;
      } catch {
        return value;
      }
    }
    if (Array.isArray(value) && value.length === 1) {
      value = value[0];
      continue;
    }
    if (value && typeof value === "object" && !(expectedKey in value)) {
      const nested = Object.values(value).find((entry) => entry && typeof entry === "object" && !Array.isArray(entry) && expectedKey in entry);
      if (nested) {
        value = nested;
        continue;
      }
    }
    break;
  }
  return value;
}

const problemItem = z.union([
  z.object({ title: looseText(160), detail: looseText(600), kind: looseEnum(["hecho", "indicio"], "indicio") }),
  z.string().transform((value) => ({ title: value.trim().slice(0, 160), detail: "", kind: "indicio" as const })),
]);

export const deepAnalysisSchema = z
  .object({
    summary: looseText(1200),
    digital_presence: looseText(1200),
    problems: looseArray(problemItem, 8),
    opportunities: looseArray(
      z.object({ service: z.string(), reason: looseText(600), priority: looseEnum(["alta", "media", "baja"], "media") }),
      12,
    ).transform((items) =>
      items.filter((item): item is typeof item & { service: ServiceId } => (SERVICE_IDS as string[]).includes(item.service)).slice(0, 6),
    ),
    sales_arguments: looseArray(text(400), 6),
    opening_line: looseText(400),
    questions: looseArray(text(300), 6),
    confidence: looseEnum(["alta", "media", "baja"], "media"),
  })
  // Only fail when there is nothing usable at all.
  .refine((value) => Boolean(value.summary || value.digital_presence || value.problems.length || value.sales_arguments.length));

export type DeepAnalysis = z.infer<typeof deepAnalysisSchema> & { model: string; generatedAt: string; websiteRead: boolean };

export const MOCKUP_LAYOUTS = ["elegante", "moderno", "calido", "minimal"] as const;
export type MockupLayout = (typeof MOCKUP_LAYOUTS)[number];
const HEX = /^#[0-9a-f]{6}$/i;

/** Kind of business, as the AI reads it from the photos, the website and the category. */
export const BUSINESS_TYPES = [
  "restaurante",
  "bar_cafe",
  "tienda",
  "bodega",
  "alojamiento",
  "belleza",
  "salud",
  "gimnasio",
  "taller",
  "academia",
  "profesional",
  "oficios",
  "otro",
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

/** Blocks the AI can compose the page with (hero and contact are always there). */
export const MOCKUP_SECTIONS = ["about", "menu", "booking", "products", "services", "appointment", "rooms", "quote", "highlights", "gallery"] as const;
export type MockupSection = (typeof MOCKUP_SECTIONS)[number];

const photoIndex = z.preprocess((value) => (typeof value === "string" ? Number(value) : value), z.number().int().min(1).max(20)).nullable().catch(null);

export const mockupStyleSchema = z.object({
  mode: looseEnum(["light", "dark", "warm"], "light"),
  corners: looseEnum(["sharp", "soft", "round"], "soft"),
  hero: looseEnum(["overlay", "split", "banner", "centered"], "overlay"),
  type: looseEnum(["classic", "modern", "bold"], "modern"),
});
export type MockupStyle = z.infer<typeof mockupStyleSchema>;

export const mockupContentSchema = z.object({
  tagline: text(120),
  hero_text: looseText(300),
  about: looseText(900),
  highlights: looseArray(z.object({ title: looseText(60), text: looseText(240) }), 6),
  cta_label: text(30).catch("Contactar"),
  cta_hint: looseText(140),
  /** English prompts for the image generator: realistic photos of this kind of business, no text or logos. */
  image_prompts: looseArray(text(400), 4).transform((items) => items.filter(Boolean)),
  /** Legacy visual layout (previews made before `style` existed). */
  layout: looseEnum(MOCKUP_LAYOUTS, "moderno"),
  /** Suggested palette, used only when the business has no colors of its own. */
  palette: z
    .object({ primary: z.string().regex(HEX), secondary: z.string().regex(HEX), accent: z.string().regex(HEX) })
    .nullable()
    .catch(null),
  business_type: looseEnum(BUSINESS_TYPES, "otro").optional(),
  /** Page blocks in the order the AI wants them. */
  sections: looseArray(looseEnum([...MOCKUP_SECTIONS, "none"] as const, "none"), 8)
    .transform((items) => [...new Set(items.filter((item): item is MockupSection => item !== "none"))])
    .optional(),
  style: mockupStyleSchema.nullable().catch(null).optional(),
  /** Menu dishes, products, services or rooms: real ones from the website when it lists them. */
  catalog_title: looseText(50).optional(),
  catalog: looseArray(
    z.object({ group: looseText(40), name: text(60), text: looseText(140), photo: photoIndex.optional() }),
    12,
  ).optional(),
  /** Photo numbers (1-based, in the order the photos were shown to the AI). */
  photos: z
    .object({ hero: photoIndex, about: photoIndex, gallery: looseArray(photoIndex, 6).transform((items) => items.filter((item): item is number => item !== null)) })
    .nullable()
    .catch(null)
    .optional(),
  /** Short notes from the AI on why it picked this design (shown in the dialog). */
  design_notes: looseText(300).optional(),
});

export type MockupContent = z.infer<typeof mockupContentSchema>;
export type StoredMockup = { content: MockupContent; model: string; generatedAt: string };
