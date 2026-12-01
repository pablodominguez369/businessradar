/**
 * Renders the website mockup from the app's own template. Every value is escaped and every URL and
 * color validated, so AI texts or third-party image URLs cannot inject markup or scripts.
 */
import type { MockupContent } from "@/lib/ai/schemas";
import type { BrandPalette } from "@/lib/brand/types";

export type MockupInput = {
  name: string;
  sector: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  socials: string[];
  logoUrl: string | null;
  photoUrls: string[];
  colors: BrandPalette | null;
  content: MockupContent;
  author: string | null;
};

const DEFAULT_COLORS: BrandPalette = { primary: "#7c3aed", secondary: "#1e1b4b", accent: "#f59e0b" };

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export function safeImageUrl(value: string | null | undefined) {
  if (!value) return null;
  if (/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value)) return value;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? escapeHtml(url.toString()) : null;
  } catch {
    return null;
  }
}

function hex(value: string | undefined, fallback: string) {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

/** Black or white text, whichever reads better on the given background. */
export function readableOn(background: string) {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(background.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? "#111111" : "#ffffff";
}

export function renderMockupHtml(input: MockupInput) {
  const colors = {
    primary: hex(input.colors?.primary, DEFAULT_COLORS.primary),
    secondary: hex(input.colors?.secondary, DEFAULT_COLORS.secondary),
    accent: hex(input.colors?.accent, DEFAULT_COLORS.accent),
  };
  const e = escapeHtml;
  const { content } = input;
  const photos = input.photoUrls.map(safeImageUrl).filter((url): url is string => Boolean(url));
  const logo = safeImageUrl(input.logoUrl);
  const heroPhoto = photos[0];
  const aboutPhoto = photos[1] ?? photos[0];
  const gallery = photos.slice(2, 8);
  const phoneHref = input.phone ? `tel:${input.phone.replace(/[^\d+]/g, "")}` : null;
  const mapQuery = encodeURIComponent([input.name, input.address, input.city].filter(Boolean).join(", "));
  const socials = input.socials.map(safeImageUrl).filter((url): url is string => Boolean(url));
  const socialLabel = (url: string) => (/instagram/i.test(url) ? "Instagram" : /facebook/i.test(url) ? "Facebook" : /tiktok/i.test(url) ? "TikTok" : "Redes");

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${e(input.name)} · Propuesta de web</title>
<style>
  :root { --primary: ${colors.primary}; --on-primary: ${readableOn(colors.primary)}; --secondary: ${colors.secondary}; --on-secondary: ${readableOn(colors.secondary)}; --accent: ${colors.accent}; --on-accent: ${readableOn(colors.accent)}; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1f2937; background: #fafafa; line-height: 1.6; }
  a { color: inherit; }
  .wrap { width: min(1100px, 100% - 32px); margin-inline: auto; }
  header { position: sticky; top: 0; z-index: 10; background: color-mix(in srgb, var(--secondary) 92%, transparent); color: var(--on-secondary); backdrop-filter: blur(6px); }
  header .wrap { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-block: 12px; }
  .brand { display: flex; align-items: center; gap: 12px; font-weight: 700; font-size: 1.15rem; text-decoration: none; }
  .brand img { height: 44px; width: auto; max-width: 140px; object-fit: contain; background: #fff; border-radius: 8px; padding: 4px; }
  nav { display: flex; gap: 20px; font-size: .95rem; }
  nav a { text-decoration: none; opacity: .9; }
  .btn { display: inline-block; background: var(--accent); color: var(--on-accent); padding: 14px 26px; border-radius: 999px; font-weight: 700; text-decoration: none; box-shadow: 0 8px 24px rgb(0 0 0 / .18); }
  .hero { position: relative; min-height: 78vh; display: grid; align-items: center; color: #fff; background: linear-gradient(135deg, var(--primary), var(--secondary)); overflow: hidden; }
  .hero img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .hero::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, rgb(0 0 0 / .72), rgb(0 0 0 / .25)); }
  .hero .wrap { position: relative; z-index: 1; padding-block: 72px; }
  .hero h1 { font-size: clamp(2.2rem, 6vw, 4rem); line-height: 1.1; margin: 0 0 16px; max-width: 14ch; }
  .hero p { font-size: 1.2rem; max-width: 52ch; margin: 0 0 28px; }
  .hint { display: block; margin-top: 12px; font-size: .9rem; opacity: .85; }
  section { padding-block: 72px; }
  h2 { font-size: clamp(1.6rem, 4vw, 2.4rem); margin: 0 0 16px; color: var(--secondary); }
  .about { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 40px; align-items: center; }
  .about img, .about .placeholder { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 20px; }
  .placeholder { background: linear-gradient(135deg, var(--primary), var(--accent)); }
  .highlights { background: #fff; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 20px; margin-top: 28px; }
  .card { border-radius: 18px; padding: 24px; background: #fafafa; border-top: 5px solid var(--primary); }
  .card h3 { margin: 0 0 8px; color: var(--secondary); }
  .gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-top: 28px; }
  .gallery img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 14px; }
  .contact { background: var(--primary); color: var(--on-primary); }
  .contact h2 { color: inherit; }
  .contact-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 20px; margin-top: 20px; }
  .contact-grid div { background: rgb(255 255 255 / .12); border-radius: 14px; padding: 18px; }
  .contact-grid strong { display: block; font-size: .85rem; text-transform: uppercase; letter-spacing: .06em; opacity: .8; }
  footer { background: var(--secondary); color: var(--on-secondary); font-size: .85rem; padding-block: 24px; }
  .ribbon { background: var(--accent); color: var(--on-accent); text-align: center; font-size: .85rem; padding: 6px 12px; font-weight: 600; }
  @media (max-width: 640px) { nav { display: none; } .hero { min-height: 70vh; } section { padding-block: 48px; } }
</style>
</head>
<body>
<div class="ribbon">Propuesta de diseño · maqueta ilustrativa, no es la web real de ${e(input.name)}</div>
<header>
  <div class="wrap">
    <a class="brand" href="#inicio">${logo ? `<img src="${logo}" alt="Logo de ${e(input.name)}">` : ""}<span>${e(input.name)}</span></a>
    <nav><a href="#nosotros">Nosotros</a><a href="#destacados">Qué ofrecemos</a>${gallery.length ? '<a href="#galeria">Galería</a>' : ""}<a href="#contacto">Contacto</a></nav>
  </div>
</header>
<main>
  <section class="hero" id="inicio">
    ${heroPhoto ? `<img src="${heroPhoto}" alt="">` : ""}
    <div class="wrap">
      <h1>${e(content.tagline)}</h1>
      <p>${e(content.hero_text)}</p>
      <a class="btn" href="#contacto">${e(content.cta_label)}</a>
      ${content.cta_hint ? `<span class="hint">${e(content.cta_hint)}</span>` : ""}
    </div>
  </section>
  <section id="nosotros">
    <div class="wrap about">
      <div><h2>Sobre ${e(input.name)}</h2><p>${e(content.about)}</p></div>
      ${aboutPhoto ? `<img src="${aboutPhoto}" alt="${e(input.name)}">` : '<div class="placeholder" aria-hidden="true"></div>'}
    </div>
  </section>
  ${
    content.highlights.length
      ? `<section class="highlights" id="destacados"><div class="wrap"><h2>Qué ofrecemos</h2><div class="cards">${content.highlights
          .map((item) => `<article class="card"><h3>${e(item.title)}</h3><p>${e(item.text)}</p></article>`)
          .join("")}</div></div></section>`
      : ""
  }
  ${
    gallery.length
      ? `<section id="galeria"><div class="wrap"><h2>Galería</h2><div class="gallery">${gallery.map((url) => `<img src="${url}" alt="" loading="lazy">`).join("")}</div></div></section>`
      : ""
  }
  <section class="contact" id="contacto">
    <div class="wrap">
      <h2>Visítanos o escríbenos</h2>
      <a class="btn" href="${phoneHref ? e(phoneHref) : "#contacto"}">${e(content.cta_label)}</a>
      <div class="contact-grid">
        ${input.address || input.city ? `<div><strong>Dónde estamos</strong>${e([input.address, input.city].filter(Boolean).join(", "))}<br><a href="https://www.openstreetmap.org/search?query=${mapQuery}" target="_blank" rel="noopener">Ver en el mapa</a></div>` : ""}
        ${input.phone ? `<div><strong>Teléfono</strong><a href="${e(phoneHref!)}">${e(input.phone)}</a></div>` : ""}
        ${input.email ? `<div><strong>Email</strong><a href="mailto:${e(input.email)}">${e(input.email)}</a></div>` : ""}
        ${socials.length ? `<div><strong>Síguenos</strong>${socials.map((url) => `<a href="${url}" target="_blank" rel="noopener">${socialLabel(url)}</a>`).join(" · ")}</div>` : ""}
      </div>
    </div>
  </section>
</main>
<footer><div class="wrap">© ${e(input.name)}${input.city ? ` · ${e(input.city)}` : ""} · Propuesta preparada${input.author ? ` por ${e(input.author)}` : ""}. Las fotos y el logo pertenecen a ${e(input.name)}.</div></footer>
</body>
</html>`;
}
