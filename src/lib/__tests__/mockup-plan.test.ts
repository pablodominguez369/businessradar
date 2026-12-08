import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { mockupContentSchema } from "@/lib/ai/schemas";
import { logoColors, prepareImage } from "@/lib/brand/image-tools";
import { brandHintsFromHtml } from "@/lib/brand/parse";
import { businessTypeOf, planPage } from "@/lib/mockup/plan";

const base = {
  tagline: "Cocina de mercado",
  hero_text: "Producto local",
  about: "Somos un restaurante familiar.",
  highlights: [{ title: "Casero", text: "Todo hecho aquí" }],
  cta_label: "Reservar mesa",
  cta_hint: "",
  image_prompts: [],
  layout: "moderno",
  palette: null,
};

describe("AI page plan", () => {
  it("parses the AI design and drops unknown sections", () => {
    const content = mockupContentSchema.parse({
      ...base,
      business_type: "Restaurante",
      sections: ["menu", "booking", "menu", "carrusel", "gallery"],
      style: { mode: "dark", corners: "sharp", hero: "centered", type: "classic" },
      catalog: [
        { group: "Entrantes", name: "Croquetas de puchero", text: "Caseras", photo: "2" },
        { group: "Principales", name: "Alboronía", text: "El guiso de la casa", photo: null },
      ],
      photos: { hero: 3, about: 1, gallery: [2, "x", 4] },
    });
    expect(content.business_type).toBe("restaurante");
    expect(content.sections).toEqual(["menu", "booking", "gallery"]);
    expect(content.catalog?.[0].photo).toBe(2);
    expect(content.photos?.gallery).toEqual([2, 4]);
  });

  it("uses the photos the AI picked and never repeats one", () => {
    const content = mockupContentSchema.parse({
      ...base,
      sections: ["about", "products", "gallery"],
      catalog: [
        { group: "Vinos", name: "Fino", text: "", photo: 4 },
        { group: "Vinos", name: "Oloroso", text: "" },
      ],
      photos: { hero: 3, about: 1, gallery: [3, 2] },
    });
    const plan = planPage(content, ["p1", "p2", "p3", "p4", "p5"], "tienda");
    expect(plan.hero).toBe("p3");
    expect(plan.about).toBe("p1");
    expect(plan.catalog.map((item) => item.photo)).toEqual(["p4", "p2"]);
    expect(plan.gallery).toEqual(["p5"]);
    expect(plan.hasCart).toBe(true);
    expect(plan.nav).toEqual(["Nosotros", "Tienda", "Galería"]);
  });

  it("falls back to sector defaults for previews made before the AI plan", () => {
    const content = mockupContentSchema.parse(base);
    expect(businessTypeOf(content, "hospitality", "Bar")).toBe("bar_cafe");
    expect(businessTypeOf(content, "beauty", "Peluquería")).toBe("belleza");
    const plan = planPage(content, [], businessTypeOf(content, "hospitality", "Restaurante"));
    // No catalog: the menu block is skipped, no photos: no gallery.
    expect(plan.sections).toEqual(["about", "booking"]);
    expect(plan.style.hero).toBe("split");
  });
});

describe("logo detection", () => {
  it("prefers schema.org and WordPress logos over favicons", () => {
    const html = `<html><head><link rel="icon" href="/fav.png"><meta name="msapplication-TileColor" content="#0a7d3b">
      <script type="application/ld+json">{"@type":"Restaurant","logo":{"@type":"ImageObject","url":"https:\\/\\/bar.es\\/logo-ld.png"}}</script></head>
      <body><header><img src="/cabecera.png"></header><img class="custom-logo" src="/wp-logo.png"></body></html>`;
    const hints = brandHintsFromHtml(html, "https://bar.es/");
    expect(hints.logoUrls.slice(0, 2)).toEqual(["https://bar.es/logo-ld.png", "https://bar.es/wp-logo.png"]);
    expect(hints.logoUrls).toContain("https://bar.es/cabecera.png");
    expect(hints.logoUrls.at(-1)).toBe("https://bar.es/fav.png");
    expect(hints.themeColor).toBe("#0a7d3b");
  });
});

describe("logo pixels", () => {
  it("measures brand colors and ignores white, black and transparency", async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#ffffff"/>
      <rect width="120" height="100" fill="#c0392b"/><rect x="120" width="60" height="100" fill="#1f6f43"/><rect x="180" width="20" height="100" fill="#000"/></svg>`;
    const colors = await logoColors(new Uint8Array(Buffer.from(svg)));
    expect(colors[0]).toMatch(/^#c[0-9a-f]3[0-9a-f]2[0-9a-f]$/);
    expect(colors[1]).toMatch(/^#1[0-9a-f]6[0-9a-f]4[0-9a-f]$/);
    expect(colors).toHaveLength(2);
  });

  it("turns WebP into JPEG the renderer can read", async () => {
    const webp = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#336699" } }).webp().toBuffer();
    const prepared = await prepareImage(new Uint8Array(webp), { maxWidth: 400 });
    expect(prepared?.mimeType).toBe("image/jpeg");
    expect(prepared?.width).toBe(400);
  });
});
