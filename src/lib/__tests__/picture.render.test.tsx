import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { renderPreviewPicture } from "@/lib/mockup/picture";

const dir = process.env.PICTURE_OUT;
const data = (file: string, type: string) => `data:${type};base64,${readFileSync(`${dir}/${file}`).toString("base64")}`;

describe.skipIf(!dir)("preview picture", () => {
  it.each(["elegante", "moderno", "calido", "minimal"] as const)("renders the %s layout", async (layout) => {
    const response = renderPreviewPicture({
      company: { name: "Alboronía", address: "Calle Latorre, 8", city: "Jerez de la Frontera", phone: "+34 956 32 29 15", email: null },
      brand: {
        logo: data("logo.png", "image/png"),
        photos: [0, 1, 2, 3].map((i) => data(`p${i}.jpg`, "image/jpeg")),
        generatedCount: 4,
        colors: { primary: "#8c3b1e", secondary: "#2b1d16", accent: "#d9a441" },
      },
      content: {
        tagline: "Cocina andaluza de siempre en el centro de Jerez",
        hero_text: "Tapas caseras, vinos de la tierra y un ambiente cercano a dos pasos de la Plaza del Arenal.",
        about: "En Alboronía cocinamos con producto de mercado y recetas de toda la vida. Ven a probar nuestra alboronía, el guiso que nos da nombre, y déjate aconsejar con los vinos de Jerez.",
        highlights: [
          { title: "Cocina casera", text: "Guisos y tapas hechos cada día con producto local." },
          { title: "Vinos de Jerez", text: "Finos, olorosos y amontillados para acompañar." },
          { title: "Reservas fáciles", text: "Llama y te guardamos mesa." },
        ],
        cta_label: "Reservar mesa",
        cta_hint: "",
        image_prompts: [],
        layout,
        palette: null,
      },
      slug: "alboronia",
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(response.status).toBe(200);
    writeFileSync(`${dir}/preview-${layout}.png`, bytes);
  }, 30_000);
});
