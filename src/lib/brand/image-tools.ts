import "server-only";

import sharp from "sharp";

import { isBrandColor } from "./parse";

export type PreparedImage = { mimeType: "image/jpeg" | "image/png"; bytes: Uint8Array; width: number; height: number };

/**
 * Normalizes any logo or photo (WebP, GIF, SVG, ICO-as-PNG, huge JPEGs) into a small PNG/JPEG the
 * picture renderer and the vision model can read. Returns null for broken or tiny images.
 */
export async function prepareImage(
  bytes: Uint8Array,
  { maxWidth = 1200, keepAlpha = false, minSide = 120 }: { maxWidth?: number; keepAlpha?: boolean; minSide?: number } = {},
): Promise<PreparedImage | null> {
  try {
    const pipeline = sharp(bytes, { density: 300, failOn: "error", animated: false }).rotate();
    const meta = await pipeline.metadata();
    if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < minSide) return null;
    const resized = pipeline.resize({ width: maxWidth, withoutEnlargement: true });
    const transparent = keepAlpha && meta.hasAlpha;
    const { data, info } = transparent
      ? await resized.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true })
      : await resized.flatten({ background: "#ffffff" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    return { mimeType: transparent ? "image/png" : "image/jpeg", bytes: new Uint8Array(data), width: info.width, height: info.height };
  } catch {
    return null;
  }
}

export function toDataUri(image: { mimeType: string; bytes: Uint8Array }) {
  return `data:${image.mimeType};base64,${Buffer.from(image.bytes).toString("base64")}`;
}

/**
 * Brand colors measured from the logo pixels (no AI): transparent, white, black and grey pixels are
 * ignored, the rest is bucketed and the most frequent buckets win. Most frequent first.
 */
export async function logoColors(bytes: Uint8Array): Promise<string[]> {
  try {
    const { data, info } = await sharp(bytes, { density: 150 })
      .resize(64, 64, { fit: "inside" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
    for (let index = 0; index < info.width * info.height; index++) {
      const [r, g, b, a] = [data[index * 4], data[index * 4 + 1], data[index * 4 + 2], data[index * 4 + 3]];
      if (a < 160) continue;
      const hex = `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
      if (!isBrandColor(hex)) continue;
      // 4 bits per channel: close shades (anti-aliasing) fall in the same bucket.
      const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
      const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
      bucket.count++;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      buckets.set(key, bucket);
    }
    const total = [...buckets.values()].reduce((sum, bucket) => sum + bucket.count, 0);
    return [...buckets.values()]
      .filter((bucket) => bucket.count >= Math.max(3, total * 0.02))
      .sort((a, b) => b.count - a.count)
      .map((bucket) =>
        `#${[bucket.r, bucket.g, bucket.b].map((sum) => Math.round(sum / bucket.count).toString(16).padStart(2, "0")).join("")}`,
      );
  } catch {
    return [];
  }
}
