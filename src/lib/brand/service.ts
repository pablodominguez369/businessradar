import "server-only";

import { randomUUID } from "node:crypto";

import { generateJson, geminiConfig, type GeminiImage } from "@/lib/ai/gemini";
import { HttpError } from "@/lib/auth";
import { findPlaceId, googlePlacesConfig, placePhotoRefs, placePhotos, type PlacePhoto } from "@/lib/sources/google-places";
import { fetchPublicImage, fetchWebsite } from "@/lib/sources/website-check";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { brandHintsFromHtml, colorsFromText, isValidHex, pickPalette } from "./parse";
import { MAX_PHOTOS, normalizeBrand, type BrandImage, type BrandKit, type BrandPalette } from "./types";

type Admin = ReturnType<typeof createAdminClient>;
export const BRAND_BUCKET = "brand-assets";
const RASTER = /^image\/(png|jpeg|webp|gif)$/;

async function imageBytes(admin: Admin, image: BrandImage, maxBytes = 3_000_000): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
  if (image.kind === "upload") {
    const { data } = await admin.storage.from(BRAND_BUCKET).download(image.path);
    if (!data) return null;
    return { mimeType: data.type || "image/jpeg", bytes: new Uint8Array(await data.arrayBuffer()) };
  }
  const result = await fetchPublicImage(image.url, maxBytes);
  return result.ok ? { mimeType: result.mimeType, bytes: result.bytes } : null;
}

async function imagesForAi(admin: Admin, images: BrandImage[]): Promise<GeminiImage[]> {
  const loaded = await Promise.all(images.map((image) => imageBytes(admin, image).catch(() => null)));
  return loaded
    .filter((item): item is { mimeType: string; bytes: Uint8Array } => Boolean(item && RASTER.test(item.mimeType)))
    .map((item) => ({ mimeType: item.mimeType, base64: Buffer.from(item.bytes).toString("base64") }));
}

/** Asks the AI for the brand palette looking at the logo (and a couple of photos). */
async function paletteFromImages(admin: Admin, name: string, logo: BrandImage, photos: BrandImage[]) {
  const images = await imagesForAi(admin, [logo, ...photos.slice(0, 2)]);
  if (images.length === 0) return null;
  const answer = await generateJson<{ primary?: string; secondary?: string; accent?: string; mood?: string }>(
    [
      `Eres diseñador web. La primera imagen es el logo de "${name}"; las demás, si hay, son fotos del negocio.`,
      "Devuelve SOLO un JSON con la paleta de marca para su web: {\"primary\":\"#RRGGBB\",\"secondary\":\"#RRGGBB\",\"accent\":\"#RRGGBB\",\"mood\":\"3-6 palabras sobre el estilo visual\"}.",
      "primary = color dominante del logo; secondary = segundo color del logo o uno que combine; accent = color para botones con buen contraste. Usa colores que existan en las imágenes, no inventes una marca nueva.",
    ].join("\n"),
    images,
    0.2,
  );
  const palette = { primary: answer.primary?.toLowerCase(), secondary: answer.secondary?.toLowerCase(), accent: answer.accent?.toLowerCase() };
  if (!isValidHex(palette.primary) || !isValidHex(palette.secondary) || !isValidHex(palette.accent)) return null;
  return { colors: palette as BrandPalette, mood: typeof answer.mood === "string" ? answer.mood.slice(0, 80) : null };
}

/** Rebuilds the brand kit from the business website, keeping anything the user uploaded. */
export async function extractBrand(admin: Admin, company: Tables<"companies">): Promise<BrandKit> {
  const previous = normalizeBrand(company.brand);
  const notes: string[] = [];
  let logo: BrandImage | null = previous.logo?.kind === "upload" ? previous.logo : null;
  const photos: BrandImage[] = previous.photos.filter((photo) => photo.kind === "upload");
  let cssColors: string[] = [];

  if (company.website) {
    const page = await fetchWebsite(company.website);
    if (page.ok) {
      const hints = brandHintsFromHtml(page.html, page.finalUrl);
      let css = hints.inlineCss;
      for (const url of hints.stylesheetUrls) {
        const sheet = await fetchWebsite(url);
        if (sheet.ok) css += `\n${sheet.html.slice(0, 500_000)}`;
      }
      cssColors = [...(hints.themeColor ? [hints.themeColor, hints.themeColor] : []), ...colorsFromText(css)];

      if (!logo) {
        for (const url of hints.logoUrls) {
          const image = await fetchPublicImage(url, 1_000_000);
          if (!image.ok) continue;
          logo = { kind: "url", url: image.finalUrl };
          if (image.mimeType === "image/svg+xml") cssColors = [...colorsFromText(new TextDecoder().decode(image.bytes)), ...cssColors];
          break;
        }
      }

      const checks = await Promise.all(hints.photoUrls.map((url) => fetchPublicImage(url, 4_000_000)));
      for (const check of checks) {
        if (photos.length >= MAX_PHOTOS) break;
        if (check.ok && RASTER.test(check.mimeType) && check.bytes.byteLength > 15_000) photos.push({ kind: "url", url: check.finalUrl });
      }
      notes.push(`Logo, colores y fotos tomados de ${new URL(page.finalUrl).hostname}.`);
    } else {
      notes.push(`No se pudo abrir su web (${page.detail}).`);
    }
  } else {
    notes.push("No tiene web conocida: sube su logo y algunas fotos (por ejemplo, guardadas de su Instagram o Facebook).");
  }

  let colors = pickPalette(cssColors);
  let colorSource: BrandKit["colorSource"] = colors ? "website" : "none";
  let mood: string | null = previous.mood;

  if (logo && geminiConfig().configured) {
    try {
      const fromAi = await paletteFromImages(admin, company.name, logo, photos);
      if (fromAi) {
        colors = fromAi.colors;
        colorSource = "ai";
        mood = fromAi.mood;
      }
    } catch (error) {
      notes.push(`La IA no pudo leer los colores del logo (${error instanceof Error ? error.message : "error"}); se usan los de su web.`);
    }
  }
  if (!logo) notes.push("No se ha encontrado logo.");
  if (photos.length === 0) notes.push("No hay fotos en su web: se usarán las de Google Maps si las hay o, si no, fotos de ejemplo hechas con IA.");

  return {
    logo,
    photos: photos.slice(0, MAX_PHOTOS),
    generated: previous.generated,
    colors,
    colorSource,
    mood,
    notes,
    extractedAt: new Date().toISOString(),
    googlePlaceId: previous.googlePlaceId,
  };
}

export async function saveBrand(admin: Admin, companyId: string, brand: BrandKit) {
  const { error } = await admin.from("companies").update({ brand: brand as unknown as Json }).eq("id", companyId);
  if (error) throw error;
}

const SIGNATURES: Array<{ mimeType: string; ext: string; test: (bytes: Uint8Array) => boolean }> = [
  { mimeType: "image/png", ext: "png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mimeType: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mimeType: "image/webp",
    ext: "webp",
    test: (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
  },
];

/** Stores a logo or photo uploaded by the user. The type is checked by content, not by the file name. */
export async function addUpload(admin: Admin, company: Tables<"companies">, kind: "logo" | "photo", file: File): Promise<BrandKit> {
  if (file.size > 5 * 1024 * 1024) throw new HttpError(400, "La imagen supera 5 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = SIGNATURES.find((signature) => signature.test(bytes));
  if (!type) throw new HttpError(400, "Formato no admitido: usa PNG, JPG o WebP");

  const path = `${company.id}/${kind}-${randomUUID()}.${type.ext}`;
  const { error } = await admin.storage.from(BRAND_BUCKET).upload(path, bytes, { contentType: type.mimeType, upsert: false });
  if (error) throw error;

  const brand = normalizeBrand(company.brand);
  const stale: string[] = [];
  if (kind === "logo") {
    if (brand.logo?.kind === "upload") stale.push(brand.logo.path);
    brand.logo = { kind: "upload", path };
    if (geminiConfig().configured) {
      try {
        const fromAi = await paletteFromImages(admin, company.name, brand.logo, brand.photos);
        if (fromAi) {
          brand.colors = fromAi.colors;
          brand.colorSource = "ai";
          brand.mood = fromAi.mood;
        }
      } catch {
        // Colors stay as they were; the user can retry from the dialog.
      }
    }
  } else {
    // Uploaded photos go first; website photos fill the remaining slots.
    const uploads = brand.photos.filter((photo) => photo.kind === "upload");
    if (uploads.length >= MAX_PHOTOS) {
      const oldest = uploads[0] as Extract<BrandImage, { kind: "upload" }>;
      stale.push(oldest.path);
      uploads.shift();
    }
    const others = brand.photos.filter((photo) => photo.kind !== "upload");
    brand.photos = [...uploads, { kind: "upload" as const, path }, ...others].slice(0, MAX_PHOTOS);
  }
  if (stale.length) await admin.storage.from(BRAND_BUCKET).remove(stale);
  brand.extractedAt ||= new Date().toISOString();
  await saveBrand(admin, company.id, brand);
  return brand;
}

/** Image URLs for the browser: uploads become short-lived signed URLs (the bucket is private). */
export async function resolveImage(admin: Admin, image: BrandImage | null, mode: "signed" | "inline" = "signed"): Promise<string | null> {
  if (!image) return null;
  if (image.kind === "url") return image.url;
  if (mode === "inline") {
    const loaded = await imageBytes(admin, image, 6_000_000);
    return loaded ? `data:${loaded.mimeType};base64,${Buffer.from(loaded.bytes).toString("base64")}` : null;
  }
  const { data } = await admin.storage.from(BRAND_BUCKET).createSignedUrl(image.path, 3600);
  return data?.signedUrl ?? null;
}

/** Stores AI-generated images, replacing the previous generated set. */
export async function saveGeneratedImages(admin: Admin, companyId: string, brand: BrandKit, images: Uint8Array[]) {
  const paths: string[] = [];
  for (const bytes of images) {
    const path = `${companyId}/generated-${randomUUID()}.jpg`;
    const { error } = await admin.storage.from(BRAND_BUCKET).upload(path, bytes, { contentType: "image/jpeg", upsert: false });
    if (!error) paths.push(path);
  }
  if (brand.generated.length) await admin.storage.from(BRAND_BUCKET).remove(brand.generated);
  const updated = { ...brand, generated: paths };
  await saveBrand(admin, companyId, updated);
  return updated;
}

export async function brandForDisplay(admin: Admin, brand: BrandKit, mode: "signed" | "inline" = "signed") {
  const generated = brand.generated.map((path) => ({ kind: "upload" as const, path }));
  const [logoUrl, ...photoUrls] = await Promise.all(
    [brand.logo, ...brand.photos, ...generated].map((image) => resolveImage(admin, image, mode)),
  );
  return {
    logoUrl,
    photoUrls: photoUrls.filter((url): url is string => Boolean(url)),
    generatedCount: generated.length,
    colors: brand.colors,
    colorSource: brand.colorSource,
    mood: brand.mood,
    notes: brand.notes,
    extractedAt: brand.extractedAt,
    hasUploads: brand.logo?.kind === "upload" || brand.photos.some((photo) => photo.kind === "upload"),
  };
}
export type BrandDisplay = Awaited<ReturnType<typeof brandForDisplay>>;

const PICTURE_TYPES = /^image\/(png|jpeg)$/;

/**
 * Logo and photos as PNG/JPEG data URIs for the preview picture (the image renderer cannot
 * read WebP and must not fetch arbitrary URLs itself). Images that fail are skipped.
 */
export async function brandForPicture(admin: Admin, brand: BrandKit, extra: PlacePhoto[] = [], maxPhotos = 5) {
  const toDataUri = async (image: BrandImage | null) => {
    if (!image) return null;
    const loaded = await imageBytes(admin, image, 3_000_000).catch(() => null);
    if (!loaded || !PICTURE_TYPES.test(loaded.mimeType)) return null;
    return `data:${loaded.mimeType};base64,${Buffer.from(loaded.bytes).toString("base64")}`;
  };
  const generated = brand.generated.map((path) => ({ kind: "upload" as const, path }));
  const [logo, ...own] = await Promise.all([toDataUri(brand.logo), ...brand.photos.slice(0, maxPhotos + 2).map(toDataUri)]);
  const google = extra
    .filter((photo) => PICTURE_TYPES.test(photo.mimeType))
    .map((photo) => `data:${photo.mimeType};base64,${Buffer.from(photo.bytes).toString("base64")}`);
  const real = [...own.filter((url): url is string => Boolean(url)), ...google].slice(0, maxPhotos);
  // AI examples only fill the gaps left by real photos.
  const fill = real.length < maxPhotos ? await Promise.all(generated.slice(0, maxPhotos - real.length).map(toDataUri)) : [];
  const filled = fill.filter((url): url is string => Boolean(url));
  return {
    logo,
    photos: [...real, ...filled],
    generatedCount: filled.length,
    colors: brand.colors,
    credits: [...new Set(extra.map((photo) => photo.author).filter((name): name is string => Boolean(name)))],
  };
}

/**
 * Photos from the business's Google Maps listing. Finds and stores the place ID the first time
 * (Google only allows storing the ID); the photos themselves are never saved.
 */
export async function googlePhotosFor(admin: Admin, company: Tables<"companies">, brand: BrandKit, max = 4): Promise<PlacePhoto[]> {
  if (!googlePlacesConfig().configured) return [];
  let placeId = brand.googlePlaceId;
  if (placeId === undefined) {
    placeId = await findPlaceId(company);
    brand.googlePlaceId = placeId; // keep the caller's copy in sync so later saves don't drop it
    await saveBrand(admin, company.id, brand);
  }
  return placeId ? placePhotos(placeId, max) : [];
}

/** How many Google Maps photos the business has (one cheap call), without downloading them. */
export async function googlePhotoCount(admin: Admin, company: Tables<"companies">, brand: BrandKit): Promise<number> {
  if (!googlePlacesConfig().configured) return 0;
  let placeId = brand.googlePlaceId;
  if (placeId === undefined) {
    placeId = await findPlaceId(company);
    brand.googlePlaceId = placeId; // keep the caller's copy in sync so later saves don't drop it
    await saveBrand(admin, company.id, brand);
  }
  return placeId ? (await placePhotoRefs(placeId)).length : 0;
}
