/** Brand kit of a business, stored in companies.brand. */
export type BrandImage = { kind: "url"; url: string } | { kind: "upload"; path: string };

export type BrandPalette = { primary: string; secondary: string; accent: string };

export type BrandKit = {
  logo: BrandImage | null;
  photos: BrandImage[];
  colors: BrandPalette | null;
  colorSource: "ai" | "website" | "none";
  mood: string | null;
  notes: string[];
  extractedAt: string;
};

export const EMPTY_BRAND: BrandKit = { logo: null, photos: [], colors: null, colorSource: "none", mood: null, notes: [], extractedAt: "" };

export const MAX_PHOTOS = 6;

export function normalizeBrand(raw: unknown): BrandKit {
  if (!raw || typeof raw !== "object") return { ...EMPTY_BRAND };
  const value = raw as Partial<BrandKit>;
  return {
    logo: value.logo ?? null,
    photos: Array.isArray(value.photos) ? value.photos.slice(0, MAX_PHOTOS) : [],
    colors: value.colors ?? null,
    colorSource: value.colorSource ?? "none",
    mood: value.mood ?? null,
    notes: Array.isArray(value.notes) ? value.notes : [],
    extractedAt: value.extractedAt ?? "",
  };
}
