import type { CSSProperties, ReactNode } from "react";
import { ImageResponse } from "next/og";

import type { MockupContent, MockupLayout } from "@/lib/ai/schemas";
import type { BrandPalette } from "@/lib/brand/types";
import { readableOn } from "@/lib/mockup/render";

const WIDTH = 1200;
const PAD = 72;
const DEFAULT_COLORS: BrandPalette = { primary: "#7c3aed", secondary: "#1e1b4b", accent: "#f59e0b" };

function hex(value: string | undefined, fallback: string) {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

/** Cuts long AI texts so the fixed-size picture never overflows. */
export function clip(value: string | null | undefined, max: number) {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export type PictureInput = {
  company: { name: string; address: string | null; city: string | null; phone: string | null; email: string | null };
  brand: { logo: string | null; photos: string[]; generatedCount: number; colors: BrandPalette | null };
  content: MockupContent;
  slug: string;
  /** Photo credits that must be shown (e.g. Google Maps authors). */
  credits?: string[];
};

type Theme = {
  layout: MockupLayout;
  colors: BrandPalette;
  page: string;
  text: string;
  muted: string;
  surface: string;
  onPrimary: string;
  onSecondary: string;
  onAccent: string;
  radius: number;
  upper: boolean;
};

function themeFor(input: PictureInput): Theme {
  const layout = input.content.layout ?? "moderno";
  const source = input.brand.colors ?? input.content.palette ?? DEFAULT_COLORS;
  const colors = {
    primary: hex(source.primary, DEFAULT_COLORS.primary),
    secondary: hex(source.secondary, DEFAULT_COLORS.secondary),
    accent: hex(source.accent, DEFAULT_COLORS.accent),
  };
  const base = {
    layout,
    colors,
    onPrimary: readableOn(colors.primary),
    onSecondary: readableOn(colors.secondary),
    onAccent: readableOn(colors.accent),
  };
  switch (layout) {
    case "elegante":
      return { ...base, page: "#111111", text: "#f5f2ec", muted: "#b9b2a6", surface: "#1b1b1b", radius: 2, upper: true };
    case "calido":
      return { ...base, page: "#fbf6ee", text: "#3b2f2a", muted: "#7a6a5f", surface: "#ffffff", radius: 28, upper: false };
    case "minimal":
      return { ...base, page: "#ffffff", text: "#111827", muted: "#6b7280", surface: "#f5f5f4", radius: 6, upper: false };
    default:
      return { ...base, page: "#f8fafc", text: "#0f172a", muted: "#475569", surface: "#ffffff", radius: 18, upper: false };
  }
}

const row = (style: CSSProperties = {}): CSSProperties => ({ display: "flex", ...style });
const col = (style: CSSProperties = {}): CSSProperties => ({ display: "flex", flexDirection: "column", ...style });

function Photo({ src, width, height, radius, fallback }: { src?: string; width: number; height: number; radius: number; fallback: string }) {
  if (!src) return <div style={row({ width, height, borderRadius: radius, background: fallback, flexShrink: 0 })} />;
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img src={src} width={width} height={height} style={{ width, height, objectFit: "cover", borderRadius: radius, flexShrink: 0 }} />;
}

function Heading({ children, theme, size = 44, color }: { children: ReactNode; theme: Theme; size?: number; color?: string }) {
  return (
    <div
      style={row({
        fontSize: theme.upper ? size * 0.72 : size,
        letterSpacing: theme.upper ? 6 : -0.5,
        textTransform: theme.upper ? "uppercase" : "none",
        color: color ?? (theme.layout === "elegante" ? theme.colors.accent : theme.colors.secondary),
        marginBottom: 18,
      })}
    >
      {children}
    </div>
  );
}

function Button({ label, theme, ghost = false }: { label: string; theme: Theme; ghost?: boolean }) {
  return (
    <div style={row()}>
      <div
        style={row({
          padding: theme.upper ? "16px 36px" : "16px 32px",
          borderRadius: theme.layout === "elegante" ? 0 : theme.layout === "minimal" ? 6 : 999,
          background: ghost ? "transparent" : theme.colors.accent,
          color: ghost ? theme.colors.accent : theme.onAccent,
          border: `2px solid ${theme.colors.accent}`,
          fontSize: theme.upper ? 18 : 22,
          letterSpacing: theme.upper ? 4 : 0,
          textTransform: theme.upper ? "uppercase" : "none",
        })}
      >
        {label}
      </div>
    </div>
  );
}

function BrowserBar({ slug }: { slug: string }) {
  return (
    <div style={row({ alignItems: "center", gap: 10, padding: "14px 20px", background: "#e5e7eb", flexShrink: 0 })}>
      {["#ef4444", "#f59e0b", "#22c55e"].map((color) => (
        <div key={color} style={row({ width: 14, height: 14, borderRadius: 7, background: color })} />
      ))}
      <div style={row({ marginLeft: 16, flex: 1, background: "#fff", borderRadius: 8, padding: "6px 14px", fontSize: 18, color: "#6b7280" })}>
        {`www.${slug}.es`}
      </div>
    </div>
  );
}

function NavBar({ input, theme, transparent = false }: { input: PictureInput; theme: Theme; transparent?: boolean }) {
  const color = transparent ? "#ffffff" : theme.layout === "moderno" ? theme.onSecondary : theme.text;
  const background = transparent ? "transparent" : theme.layout === "moderno" ? theme.colors.secondary : theme.page;
  return (
    <div
      style={row({
        height: 96,
        alignItems: "center",
        justifyContent: "space-between",
        padding: `0 ${PAD}px`,
        background,
        color,
        flexShrink: 0,
        position: "relative",
        borderBottom: theme.layout === "minimal" ? "1px solid #e5e7eb" : "none",
      })}
    >
      <div style={row({ alignItems: "center", gap: 16 })}>
        {input.brand.logo && (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img src={input.brand.logo} height={52} style={{ height: 52, maxWidth: 150, objectFit: "contain", background: "#fff", borderRadius: 8, padding: 4 }} />
        )}
        <div style={row({ fontSize: theme.upper ? 24 : 30, letterSpacing: theme.upper ? 6 : 0, textTransform: theme.upper ? "uppercase" : "none" })}>
          {clip(input.company.name, 34)}
        </div>
      </div>
      <div style={row({ gap: 30, fontSize: 19, opacity: 0.85, textTransform: theme.upper ? "uppercase" : "none", letterSpacing: theme.upper ? 3 : 0 })}>
        <div style={row()}>Inicio</div>
        <div style={row()}>Nosotros</div>
        <div style={row()}>Galería</div>
        <div style={row()}>Contacto</div>
      </div>
    </div>
  );
}

/* ---------- Hero variants ---------- */

const HERO_OVERLAY_HEIGHT = 680;

function HeroOverlay({ input, theme, centered }: { input: PictureInput; theme: Theme; centered: boolean }) {
  const height = HERO_OVERLAY_HEIGHT;
  const [hero] = input.brand.photos;
  return (
    <div
      style={col({
        position: "relative",
        height,
        color: "#fff",
        flexShrink: 0,
        background: `linear-gradient(135deg, ${theme.colors.primary}, ${theme.colors.secondary})`,
      })}
    >
      {hero && (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img src={hero} width={WIDTH} height={height} style={{ position: "absolute", top: 0, left: 0, width: WIDTH, height, objectFit: "cover" }} />
      )}
      <div
        style={row({
          position: "absolute",
          top: 0,
          left: 0,
          width: WIDTH,
          height,
          background: centered ? "rgba(0,0,0,0.55)" : "linear-gradient(90deg, rgba(0,0,0,0.78), rgba(0,0,0,0.1))",
        })}
      />
      <NavBar input={input} theme={theme} transparent />
      <div
        style={col({
          flex: 1,
          justifyContent: "center",
          alignItems: centered ? "center" : "flex-start",
          padding: `0 ${PAD}px 60px`,
          position: "relative",
        })}
      >
        {theme.upper && <div style={row({ width: 60, height: 2, background: theme.colors.accent, marginBottom: 28 })} />}
        <div
          style={row({
            fontSize: theme.upper ? 54 : 66,
            lineHeight: 1.12,
            maxWidth: centered ? 940 : 760,
            marginBottom: 22,
            letterSpacing: theme.upper ? 4 : -1,
            textTransform: theme.upper ? "uppercase" : "none",
            textAlign: centered ? "center" : "left",
            justifyContent: centered ? "center" : "flex-start",
          })}
        >
          {clip(input.content.tagline, 64)}
        </div>
        <div
          style={row({
            fontSize: 25,
            lineHeight: 1.5,
            maxWidth: 720,
            marginBottom: 34,
            opacity: 0.92,
            textAlign: centered ? "center" : "left",
            justifyContent: centered ? "center" : "flex-start",
          })}
        >
          {clip(input.content.hero_text, 180)}
        </div>
        <Button label={clip(input.content.cta_label, 28)} theme={theme} ghost={centered} />
      </div>
    </div>
  );
}

function HeroSplit({ input, theme }: { input: PictureInput; theme: Theme }) {
  const [hero] = input.brand.photos;
  return (
    <div style={col({ flexShrink: 0 })}>
      <NavBar input={input} theme={theme} />
      <div style={row({ height: 600 })}>
        <div style={col({ width: 600, justifyContent: "center", padding: `0 ${PAD}px`, background: theme.colors.primary, color: theme.onPrimary })}>
          <div style={row({ fontSize: 56, lineHeight: 1.08, marginBottom: 22, letterSpacing: -1 })}>{clip(input.content.tagline, 60)}</div>
          <div style={row({ fontSize: 23, lineHeight: 1.5, marginBottom: 34, opacity: 0.92 })}>{clip(input.content.hero_text, 170)}</div>
          <Button label={clip(input.content.cta_label, 28)} theme={theme} />
        </div>
        <Photo src={hero} width={600} height={600} radius={0} fallback={theme.colors.secondary} />
      </div>
    </div>
  );
}

function HeroMinimal({ input, theme }: { input: PictureInput; theme: Theme }) {
  const [hero] = input.brand.photos;
  return (
    <div style={col({ flexShrink: 0 })}>
      <NavBar input={input} theme={theme} />
      <div style={col({ height: 340, justifyContent: "center", padding: `0 ${PAD}px` })}>
        <div style={row({ fontSize: 18, letterSpacing: 4, color: theme.colors.primary, textTransform: "uppercase", marginBottom: 18 })}>
          {clip(input.company.city ?? input.company.name, 40)}
        </div>
        <div style={row({ fontSize: 66, lineHeight: 1.05, letterSpacing: -2, color: theme.text, maxWidth: 1000, marginBottom: 24 })}>
          {clip(input.content.tagline, 60)}
        </div>
        <div style={row({ alignItems: "center", gap: 40 })}>
          <div style={row({ fontSize: 23, lineHeight: 1.5, color: theme.muted, maxWidth: 640 })}>{clip(input.content.hero_text, 160)}</div>
          <Button label={clip(input.content.cta_label, 28)} theme={theme} />
        </div>
      </div>
      <div style={row({ padding: `0 ${PAD}px` })}>
        <Photo src={hero} width={WIDTH - PAD * 2} height={440} radius={theme.radius} fallback={theme.colors.primary} />
      </div>
    </div>
  );
}

/* ---------- Shared sections ---------- */

function About({ input, theme, photo, reverse }: { input: PictureInput; theme: Theme; photo?: string; reverse: boolean }) {
  const text = (
    <div style={col({ flex: 1 })}>
      <Heading theme={theme}>{clip(`Sobre ${input.company.name}`, 38)}</Heading>
      <div style={row({ fontSize: 22, lineHeight: 1.6, color: theme.muted })}>{clip(input.content.about, 400)}</div>
    </div>
  );
  const picture = <Photo src={photo} width={470} height={360} radius={theme.radius} fallback={theme.colors.accent} />;
  return (
    <div style={row({ height: 504, gap: 56, padding: `0 ${PAD}px`, alignItems: "center", flexShrink: 0 })}>
      {reverse ? picture : text}
      {reverse ? text : picture}
    </div>
  );
}

function Highlights({ input, theme }: { input: PictureInput; theme: Theme }) {
  const items = input.content.highlights.slice(0, 3);
  if (!items.length) return null;
  const card = (item: { title: string; text: string }, index: number) => {
    const common: CSSProperties = { flex: 1, padding: 30, borderRadius: theme.radius };
    if (theme.layout === "elegante") {
      return (
        <div key={index} style={col({ ...common, borderTop: `1px solid ${theme.colors.accent}`, borderRadius: 0, padding: "30px 8px" })}>
          <div style={row({ fontSize: 40, color: theme.colors.accent, marginBottom: 14 })}>{`0${index + 1}`}</div>
          <div style={row({ fontSize: 22, letterSpacing: 3, textTransform: "uppercase", marginBottom: 10 })}>{clip(item.title, 34)}</div>
          <div style={row({ fontSize: 19, lineHeight: 1.55, color: theme.muted })}>{clip(item.text, 130)}</div>
        </div>
      );
    }
    if (theme.layout === "moderno") {
      const background = [theme.colors.primary, theme.colors.secondary, theme.colors.accent][index];
      return (
        <div key={index} style={col({ ...common, background, color: readableOn(background) })}>
          <div style={row({ fontSize: 27, marginBottom: 12 })}>{clip(item.title, 34)}</div>
          <div style={row({ fontSize: 20, lineHeight: 1.5, opacity: 0.92 })}>{clip(item.text, 130)}</div>
        </div>
      );
    }
    return (
      <div key={index} style={col({ ...common, background: theme.surface, border: theme.layout === "minimal" ? "1px solid #e5e7eb" : "none" })}>
        <div
          style={row({
            width: 46,
            height: 46,
            borderRadius: 23,
            background: theme.colors.primary,
            color: theme.onPrimary,
            alignItems: "center",
            justifyContent: "center",
            fontSize: 22,
            marginBottom: 18,
          })}
        >
          {String(index + 1)}
        </div>
        <div style={row({ fontSize: 26, color: theme.colors.secondary, marginBottom: 10 })}>{clip(item.title, 34)}</div>
        <div style={row({ fontSize: 20, lineHeight: 1.5, color: theme.muted })}>{clip(item.text, 130)}</div>
      </div>
    );
  };
  const background = theme.layout === "calido" ? "#f3eadb" : theme.layout === "elegante" ? theme.surface : "transparent";
  return (
    <div style={col({ height: 400, justifyContent: "center", padding: `0 ${PAD}px`, background, flexShrink: 0 })}>
      <Heading theme={theme}>Qué ofrecemos</Heading>
      <div style={row({ gap: 24, marginTop: 8 })}>{items.map(card)}</div>
    </div>
  );
}

function galleryHeight(count: number, layout: MockupLayout) {
  if (!count) return 0;
  if (layout === "moderno" && count >= 3) return 456 + 72 + 40;
  return (count === 1 ? 420 : 300) + 72 + 40;
}

function Gallery({ photos, theme }: { photos: string[]; theme: Theme }) {
  if (!photos.length) return null;
  const inner = WIDTH - PAD * 2;
  const frame = (children: ReactNode) => (
    <div style={row({ height: galleryHeight(photos.length, theme.layout), gap: 16, padding: `40px ${PAD}px 72px`, flexShrink: 0 })}>{children}</div>
  );
  if (theme.layout === "moderno" && photos.length >= 3) {
    const big = Math.round(inner * 0.58);
    const small = inner - big - 16;
    return frame(
      <>
        <Photo src={photos[0]} width={big} height={456} radius={theme.radius} fallback={theme.colors.primary} />
        <div style={col({ gap: 16 })}>
          <Photo src={photos[1]} width={small} height={220} radius={theme.radius} fallback={theme.colors.primary} />
          <Photo src={photos[2]} width={small} height={220} radius={theme.radius} fallback={theme.colors.primary} />
        </div>
      </>,
    );
  }
  const shown = photos.slice(0, 3);
  const width = Math.floor((inner - 16 * (shown.length - 1)) / shown.length);
  return frame(
    shown.map((photo, index) => (
      <Photo key={index} src={photo} width={width} height={shown.length === 1 ? 420 : 300} radius={theme.radius} fallback={theme.colors.primary} />
    )),
  );
}

const CONTACT_HEIGHT = 380;

function Contact({ input, theme }: { input: PictureInput; theme: Theme }) {
  const place = [input.company.address, input.company.city].filter(Boolean).join(", ");
  const boxes = [
    place ? { label: "Dónde estamos", value: clip(place, 60) } : null,
    input.company.phone ? { label: "Teléfono", value: input.company.phone } : null,
    input.company.email ? { label: "Email", value: clip(input.company.email, 36) } : null,
  ].filter((box): box is { label: string; value: string } => Boolean(box));
  const background = theme.layout === "elegante" ? "#000000" : theme.layout === "minimal" ? theme.colors.secondary : theme.colors.primary;
  const color = readableOn(background);
  return (
    <div style={col({ height: CONTACT_HEIGHT, justifyContent: "center", padding: `0 ${PAD}px`, background, color, flexShrink: 0 })}>
      <Heading theme={theme} color={theme.layout === "elegante" ? theme.colors.accent : color}>
        Visítanos o escríbenos
      </Heading>
      <div style={row({ gap: 24, marginBottom: 32 })}>
        {boxes.map((box) => (
          <div key={box.label} style={col({ flex: 1, padding: 24, borderRadius: Math.min(theme.radius, 16), background: "rgba(255,255,255,0.12)" })}>
            <div style={row({ fontSize: 15, letterSpacing: 3, opacity: 0.75, marginBottom: 8 })}>{box.label.toUpperCase()}</div>
            <div style={row({ fontSize: 23 })}>{box.value}</div>
          </div>
        ))}
      </div>
      <Button label={clip(input.content.cta_label, 28)} theme={theme} ghost={theme.layout === "elegante"} />
    </div>
  );
}

const FOOTER_HEIGHT = 56;

function Footer({ input, theme }: { input: PictureInput; theme: Theme }) {
  const notes = [`Vista previa de propuesta: no es la web real de ${clip(input.company.name, 36)}`];
  if (input.brand.generatedCount) notes.push("algunas fotos son ejemplos generados con IA");
  if (input.credits?.length) notes.push(`Fotos: Google Maps (${clip(input.credits.join(", "), 80)})`);
  return (
    <div
      style={row({
        height: FOOTER_HEIGHT,
        alignItems: "center",
        justifyContent: "center",
        padding: "0 32px",
        background: theme.colors.secondary,
        color: theme.onSecondary,
        fontSize: 16,
        flexShrink: 0,
      })}
    >
      {clip(notes.join(" · "), 170)}
    </div>
  );
}

/** The website preview ("cómo quedaría su web") as one PNG, rendered with next/og. */
export function renderPreviewPicture(input: PictureInput) {
  const theme = themeFor(input);
  const [, about, ...rest] = input.brand.photos;
  const gallery = rest.slice(0, 3);
  const hasHighlights = input.content.highlights.length > 0;

  const hero =
    theme.layout === "moderno" ? (
      <HeroSplit input={input} theme={theme} />
    ) : theme.layout === "minimal" ? (
      <HeroMinimal input={input} theme={theme} />
    ) : (
      <HeroOverlay input={input} theme={theme} centered={theme.layout === "elegante"} />
    );

  // Every block has a fixed height, so the canvas fits the content exactly.
  const heroHeight = theme.layout === "moderno" ? 96 + 600 : theme.layout === "minimal" ? 96 + 340 + 440 : HERO_OVERLAY_HEIGHT;
  const height = 58 + heroHeight + 504 + (hasHighlights ? 400 : 0) + galleryHeight(gallery.length, theme.layout) + CONTACT_HEIGHT + FOOTER_HEIGHT;

  return new ImageResponse(
    (
      <div style={col({ width: WIDTH, height, background: theme.page, color: theme.text, fontSize: 22 })}>
        <BrowserBar slug={input.slug} />
        {hero}
        <About input={input} theme={theme} photo={about} reverse={theme.layout === "calido" || theme.layout === "elegante"} />
        <Highlights input={input} theme={theme} />
        <Gallery photos={gallery} theme={theme} />
        <Contact input={input} theme={theme} />
        <Footer input={input} theme={theme} />
      </div>
    ),
    { width: WIDTH, height },
  );
}
