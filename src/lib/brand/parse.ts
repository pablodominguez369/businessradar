/** Pure helpers to read a brand (logo, photos, colors) from a website's HTML/CSS. No network. */
import type { BrandPalette } from "./types";

const HEX = /#([0-9a-f]{6}|[0-9a-f]{3})\b/gi;

function absolute(raw: string | undefined | null, base: string): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim().replace(/&amp;/g, "&"), base);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function attr(tag: string, name: string) {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match ? (match[2] ?? match[3] ?? match[4] ?? null) : null;
}

export function expandHex(hex: string) {
  const value = hex.replace("#", "").toLowerCase();
  return `#${value.length === 3 ? value.split("").map((char) => char + char).join("") : value}`;
}

export function isValidHex(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function hsl(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const saturation = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
  return { saturation, lightness };
}

/** Brand-like colors only: drops greys, near-white and near-black. */
export function isBrandColor(hex: string) {
  const { saturation, lightness } = hsl(hex);
  return saturation >= 0.25 && lightness >= 0.15 && lightness <= 0.85;
}

function distance(a: string, b: string) {
  const channels = (hex: string) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const [x, y] = [channels(a), channels(b)];
  return Math.sqrt(x.reduce((sum, value, index) => sum + (value - y[index]) ** 2, 0));
}

/** Most frequent brand-like colors in CSS/SVG text, most frequent first. */
export function colorsFromText(text: string): string[] {
  const counts = new Map<string, number>();
  for (const match of text.matchAll(HEX)) {
    const hex = expandHex(match[0]);
    if (isBrandColor(hex)) counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
}

/** Picks three clearly different colors; null when the site has no brand-like colors. */
export function pickPalette(colors: string[]): BrandPalette | null {
  const picked: string[] = [];
  for (const color of colors) {
    if (picked.every((existing) => distance(existing, color) > 60)) picked.push(color);
    if (picked.length === 3) break;
  }
  if (picked.length === 0) return null;
  return { primary: picked[0], secondary: picked[1] ?? picked[0], accent: picked[2] ?? picked[1] ?? picked[0] };
}

export type HtmlBrandHints = {
  logoUrls: string[];
  photoUrls: string[];
  themeColor: string | null;
  stylesheetUrls: string[];
  inlineCss: string;
};

export function brandHintsFromHtml(html: string, baseUrl: string): HtmlBrandHints {
  const head = html.slice(0, 600_000);
  const tags = (pattern: RegExp) => [...head.matchAll(pattern)].map((match) => match[0]);
  const metas = tags(/<meta\b[^>]*>/gi);
  const links = tags(/<link\b[^>]*>/gi);
  const images = tags(/<img\b[^>]*>/gi);

  const meta = (key: string) =>
    metas.find((tag) => (attr(tag, "property") ?? attr(tag, "name"))?.toLowerCase() === key) ?? null;
  const ogImage = absolute(meta("og:image") ? attr(meta("og:image")!, "content") : null, baseUrl);
  const themeRaw = meta("theme-color") ? attr(meta("theme-color")!, "content") : null;
  const tileRaw = meta("msapplication-tilecolor") ? attr(meta("msapplication-tilecolor")!, "content") : null;
  const themeColor = [themeRaw, tileRaw]
    .filter((value): value is string => Boolean(value) && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value!.trim()))
    .map((value) => expandHex(value.trim()))
    .find(isBrandColor) ?? null;

  const imgSrc = (tag: string) => absolute(attr(tag, "data-src") ?? attr(tag, "src"), baseUrl);
  // Strongest signals first: schema.org / WordPress custom logo, then <img> marked as logo, then the first image of <header>.
  const jsonLdLogos = [...head.matchAll(/"logo"\s*:\s*(?:\{[^}]*?"url"\s*:\s*)?"([^"]+)"/gi)].map((match) => absolute(match[1].replace(/\\\//g, "/"), baseUrl));
  const itemprop = images.filter((tag) => /itemprop\s*=\s*["']?logo/i.test(tag) || /custom-logo/i.test(attr(tag, "class") ?? "")).map(imgSrc);
  const logoFromImg = images
    .filter((tag) => /logo|brand/i.test(`${attr(tag, "class") ?? ""} ${attr(tag, "id") ?? ""} ${attr(tag, "alt") ?? ""} ${attr(tag, "src") ?? ""}`))
    .map(imgSrc);
  const headerBlock = head.match(/<header\b[\s\S]*?<\/header>/i)?.[0] ?? "";
  const headerImg = [...headerBlock.matchAll(/<img\b[^>]*>/gi)].slice(0, 1).map((match) => imgSrc(match[0]));
  const ogLogo = meta("og:logo") ? absolute(attr(meta("og:logo")!, "content"), baseUrl) : null;
  const icons = links
    .filter((tag) => /apple-touch-icon|icon/i.test(attr(tag, "rel") ?? ""))
    .sort((a, b) => Number(/apple-touch-icon/i.test(attr(b, "rel") ?? "")) - Number(/apple-touch-icon/i.test(attr(a, "rel") ?? "")))
    .map((tag) => absolute(attr(tag, "href"), baseUrl));

  const photos = images
    .filter((tag) => !/logo|icon|sprite|pixel|tracking|avatar|flag|banderas?|payment|badge/i.test(tag))
    .map((tag) => {
      const srcset = attr(tag, "srcset") ?? attr(tag, "data-srcset");
      const largest = srcset?.split(",").map((part) => part.trim().split(/\s+/)[0]).pop();
      return absolute(largest ?? attr(tag, "data-src") ?? attr(tag, "src"), baseUrl);
    })
    .filter((url): url is string => Boolean(url) && /\.(jpe?g|webp|png)(\?|$)/i.test(url!));

  const stylesheetUrls = links
    .filter((tag) => /stylesheet/i.test(attr(tag, "rel") ?? ""))
    .map((tag) => absolute(attr(tag, "href"), baseUrl))
    .filter((url): url is string => Boolean(url) && !/fonts\.googleapis|font-awesome|bootstrap(\.min)?\.css/i.test(url!));

  const inlineCss = [
    ...[...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]),
    ...[...head.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)].map((match) => match[1]),
  ].join("\n");

  const unique = (values: Array<string | null>) => [...new Set(values.filter((value): value is string => Boolean(value)))];
  return {
    logoUrls: unique([...jsonLdLogos, ogLogo, ...itemprop, ...logoFromImg, ...headerImg, ...icons]).slice(0, 6),
    photoUrls: unique([ogImage, ...photos]).slice(0, 10),
    themeColor,
    stylesheetUrls: stylesheetUrls.slice(0, 2),
    inlineCss,
  };
}
