import { describe, expect, it } from "vitest";

import { pageDigest } from "@/lib/ai/page-digest";
import { deepAnalysisSchema } from "@/lib/ai/schemas";
import { brandHintsFromHtml, colorsFromText, pickPalette } from "@/lib/brand/parse";
import { readableOn, renderMockupHtml } from "@/lib/mockup/render";

const content = {
  tagline: "Sabor de Jerez",
  hero_text: "Tapas y vinos <script>alert(1)</script>",
  about: "Un tabanco de toda la vida.",
  highlights: [{ title: "Vinos", text: "De la tierra" }],
  cta_label: "Reservar",
  cta_hint: "",
  image_prompts: [],
  layout: "moderno" as const,
  palette: null,
};

describe("brand parsing", () => {
  const html = `<html><head><meta name="theme-color" content="#b91c1c"><meta property="og:image" content="/img/portada.jpg">
    <link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/css/site.css">
    <style>.a{color:#b91c1c}.b{background:#b91c1c}.c{color:#ffffff}.d{color:#1d4ed8}</style></head>
    <body><img class="site-logo" src="/img/logo.png"><img src="/img/plato.jpg"><img src="/img/icon-whatsapp.png"></body></html>`;

  it("finds logo, photos, stylesheets and brand colors", () => {
    const hints = brandHintsFromHtml(html, "https://tabanco.es/");
    expect(hints.logoUrls[0]).toBe("https://tabanco.es/img/logo.png");
    expect(hints.photoUrls).toEqual(["https://tabanco.es/img/portada.jpg", "https://tabanco.es/img/plato.jpg"]);
    expect(hints.stylesheetUrls).toEqual(["https://tabanco.es/css/site.css"]);
    expect(hints.themeColor).toBe("#b91c1c");
    const colors = colorsFromText(hints.inlineCss);
    expect(colors[0]).toBe("#b91c1c");
    expect(colors).not.toContain("#ffffff");
    expect(pickPalette(colors)?.secondary).toBe("#1d4ed8");
  });
});

describe("mockup renderer", () => {
  it("escapes AI text and drops unsafe URLs", () => {
    const page = renderMockupHtml({
      name: 'Bar "Pepe"',
      sector: null,
      city: "Jerez",
      address: null,
      phone: "+34 956 00 00 00",
      email: null,
      socials: ["javascript:alert(1)", "https://instagram.com/barpepe"],
      logoUrl: "javascript:alert(1)",
      photoUrls: ["https://barpepe.es/foto.jpg"],
      colors: { primary: "#ffeeaa", secondary: "#111111", accent: "red;}body{display:none" },
      content,
    author: null,
    });
    expect(page).not.toContain("<script>");
    expect(page).toContain("&lt;script&gt;");
    expect(page).not.toContain("javascript:");
    expect(page).toContain("https://barpepe.es/foto.jpg");
    expect(page).toContain("Bar &quot;Pepe&quot;");
    expect(page).not.toContain("display:none");
    expect(page).toContain('href="tel:+34956000000"');
  });

  it("picks readable text colors", () => {
    expect(readableOn("#ffeeaa")).toBe("#111111");
    expect(readableOn("#1e1b4b")).toBe("#ffffff");
  });
});

describe("AI output validation", () => {
  it("keeps only known services and trims lists", () => {
    const parsed = deepAnalysisSchema.parse({
      summary: "Bar sin web",
      problems: [{ title: "Sin web", detail: "No aparece", kind: "otro" }],
      opportunities: [
        { service: "web_development", reason: "Necesita web", priority: "alta" },
        { service: "seo_magic", reason: "?", priority: "alta" },
      ],
      confidence: "muy alta",
    });
    expect(parsed.problems[0].kind).toBe("indicio");
    expect(parsed.opportunities.map((item) => item.service)).toEqual(["web_development"]);
    expect(parsed.confidence).toBe("media");
    expect(parsed.sales_arguments).toEqual([]);
  });

  it("summarizes a homepage", () => {
    const digest = pageDigest("<title>Tabanco</title><meta name=\"description\" content=\"Vinos\"><body><h1>Hola</h1><script>x()</script><p>Texto</p></body>");
    expect(digest).toMatchObject({ title: "Tabanco", description: "Vinos", headings: ["Hola"] });
    expect(digest.body).not.toContain("x()");
  });
});
