import { ImageResponse } from "next/og";

import type { MockupContent } from "@/lib/ai/schemas";
import type { BrandPalette } from "@/lib/brand/types";
import { readableOn } from "@/lib/mockup/render";

const WIDTH = 1200;
const DEFAULT_COLORS = {
  primary: "#7c3aed",
  secondary: "#1e1b4b",
  accent: "#f59e0b",
};

function hex(value: string | undefined, fallback: string) {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

/** Cuts long AI texts so the fixed-size picture never overflows. */
export function clip(value: string | null | undefined, max: number) {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export type PictureInput = {
  company: {
    name: string;
    address: string | null;
    city: string | null;
    phone: string | null;
    email: string | null;
  };
  brand: {
    logo: string | null;
    photos: string[];
    generatedCount: number;
    colors: BrandPalette | null;
  };
  content: MockupContent;
  slug: string;
};

/** The website preview ("cómo quedaría su web") as one PNG, rendered with next/og. */
export function renderPreviewPicture({
  company,
  brand,
  content,
  slug,
}: PictureInput) {
  const colors = {
    primary: hex(brand.colors?.primary, DEFAULT_COLORS.primary),
    secondary: hex(brand.colors?.secondary, DEFAULT_COLORS.secondary),
    accent: hex(brand.colors?.accent, DEFAULT_COLORS.accent),
  };
  const onPrimary = readableOn(colors.primary);
  const onSecondary = readableOn(colors.secondary);
  const onAccent = readableOn(colors.accent);
  const [hero, about, ...rest] = brand.photos;
  const gallery = rest.slice(0, 3);
  const highlights = content.highlights.slice(0, 3);
  const place = [company.address, company.city].filter(Boolean).join(", ");
  // Fixed blocks: browser bar 66, header 92, hero 560, about 452, contact 340, disclaimer 50.
  const height = 1560 + (highlights.length ? 340 : 0) + (gallery.length ? 280 : 0);

  return new ImageResponse(
    <div
      style={{
        width: WIDTH,
        height,
        display: "flex",
        flexDirection: "column",
        background: "#fafafa",
        color: "#1f2937",
        fontSize: 22,
      }}
    >
      {/* Browser frame */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "14px 20px",
          background: "#e5e7eb",
        }}
      >
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            background: "#ef4444",
          }}
        />
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            background: "#f59e0b",
          }}
        />
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            background: "#22c55e",
          }}
        />
        <div
          style={{
            display: "flex",
            marginLeft: 16,
            flex: 1,
            background: "#fff",
            borderRadius: 8,
            padding: "6px 14px",
            fontSize: 18,
            color: "#6b7280",
          }}
        >
          {`www.${slug}.es`}
        </div>
      </div>

      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "18px 48px",
          background: colors.secondary,
          color: onSecondary,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {brand.logo && (
            // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
            <img
              src={brand.logo}
              height={56}
              style={{
                height: 56,
                maxWidth: 160,
                objectFit: "contain",
                background: "#fff",
                borderRadius: 10,
                padding: 4,
              }}
            />
          )}
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700 }}>
            {clip(company.name, 40)}
          </div>
        </div>
        <div style={{ display: "flex", gap: 28, fontSize: 20, opacity: 0.9 }}>
          <div style={{ display: "flex" }}>Nosotros</div>
          <div style={{ display: "flex" }}>Qué ofrecemos</div>
          <div style={{ display: "flex" }}>Contacto</div>
        </div>
      </div>

      {/* Hero */}
      <div
        style={{
          display: "flex",
          position: "relative",
          height: 560,
          background: `linear-gradient(135deg, ${colors.primary}, ${colors.secondary})`,
          color: "#fff",
        }}
      >
        {hero && (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img
            src={hero}
            width={WIDTH}
            height={560}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: WIDTH,
              height: 560,
              objectFit: "cover",
            }}
          />
        )}
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: 0,
            left: 0,
            width: WIDTH,
            height: 560,
            background:
              "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0.2))",
          }}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "0 64px",
            width: 820,
            position: "relative",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 64,
              fontWeight: 700,
              lineHeight: 1.1,
              marginBottom: 20,
            }}
          >
            {clip(content.tagline, 70)}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 26,
              lineHeight: 1.45,
              marginBottom: 32,
            }}
          >
            {clip(content.hero_text, 200)}
          </div>
          <div style={{ display: "flex" }}>
            <div
              style={{
                display: "flex",
                background: colors.accent,
                color: onAccent,
                padding: "16px 34px",
                borderRadius: 999,
                fontSize: 24,
                fontWeight: 700,
              }}
            >
              {clip(content.cta_label, 30)}
            </div>
          </div>
        </div>
      </div>

      {/* About */}
      <div
        style={{
          display: "flex",
          gap: 48,
          padding: "56px 64px",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div
            style={{
              display: "flex",
              fontSize: 40,
              fontWeight: 700,
              color: colors.secondary,
              marginBottom: 16,
            }}
          >
            {clip(`Sobre ${company.name}`, 40)}
          </div>
          <div style={{ display: "flex", fontSize: 22, lineHeight: 1.55 }}>
            {clip(content.about, 420)}
          </div>
        </div>
        {about ? (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img
            src={about}
            width={460}
            height={340}
            style={{
              width: 460,
              height: 340,
              objectFit: "cover",
              borderRadius: 24,
            }}
          />
        ) : (
          <div
            style={{
              display: "flex",
              width: 460,
              height: 340,
              borderRadius: 24,
              background: `linear-gradient(135deg, ${colors.primary}, ${colors.accent})`,
            }}
          />
        )}
      </div>

      {/* Highlights */}
      {highlights.length > 0 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            padding: "8px 64px 48px",
            background: "#fff",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 40,
              fontWeight: 700,
              color: colors.secondary,
              margin: "40px 0 24px",
            }}
          >
            Qué ofrecemos
          </div>
          <div style={{ display: "flex", gap: 24 }}>
            {highlights.map((item, index) => (
              <div
                key={index}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  padding: 28,
                  borderRadius: 20,
                  background: "#fafafa",
                  borderTop: `6px solid ${colors.primary}`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    fontSize: 26,
                    fontWeight: 700,
                    color: colors.secondary,
                    marginBottom: 10,
                  }}
                >
                  {clip(item.title, 40)}
                </div>
                <div style={{ display: "flex", fontSize: 20, lineHeight: 1.5 }}>
                  {clip(item.text, 140)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Gallery */}
      {gallery.length > 0 && (
        <div style={{ display: "flex", gap: 16, padding: "40px 64px" }}>
          {gallery.map((photo, index) => (
            // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
            <img
              key={index}
              src={photo}
              width={340}
              height={240}
              style={{
                flex: 1,
                height: 240,
                objectFit: "cover",
                borderRadius: 18,
              }}
            />
          ))}
        </div>
      )}

      {/* Contact */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          padding: "48px 64px",
          background: colors.primary,
          color: onPrimary,
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 40,
            fontWeight: 700,
            marginBottom: 24,
          }}
        >
          Visítanos o escríbenos
        </div>
        <div style={{ display: "flex", gap: 24 }}>
          {place && (
            <ContactBox label="Dónde estamos" value={clip(place, 70)} />
          )}
          {company.phone && (
            <ContactBox label="Teléfono" value={company.phone} />
          )}
          {company.email && (
            <ContactBox label="Email" value={clip(company.email, 40)} />
          )}
        </div>
      </div>

      {/* Disclaimer */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          padding: "14px 24px",
          background: colors.secondary,
          color: onSecondary,
          fontSize: 18,
        }}
      >
        {`Vista previa de propuesta: no es la web real de ${clip(company.name, 40)}${brand.generatedCount ? " · fotos de ejemplo generadas con IA" : ""}`}
      </div>
    </div>,
    { width: WIDTH, height },
  );
}

function ContactBox({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        padding: 22,
        borderRadius: 16,
        background: "rgba(255,255,255,0.14)",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 16,
          letterSpacing: 2,
          opacity: 0.8,
          marginBottom: 6,
        }}
      >
        {label.toUpperCase()}
      </div>
      <div style={{ display: "flex", fontSize: 24 }}>{value}</div>
    </div>
  );
}
