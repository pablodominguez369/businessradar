import type { CSSProperties, ReactNode } from "react";
import { ImageResponse } from "next/og";

import type { MockupContent } from "@/lib/ai/schemas";
import type { BrandPalette } from "@/lib/brand/types";
import { businessTypeOf, planPage, type CatalogItem, type PagePlan } from "@/lib/mockup/plan";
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
  company: { name: string; address: string | null; city: string | null; phone: string | null; email: string | null; sector?: string | null; sector_id?: string | null };
  /** photos: index-stable (the AI's photo numbers are 1-based positions in this list). */
  brand: { logo: string | null; photos: string[]; generatedCount: number; colors: BrandPalette | null };
  content: MockupContent;
  slug: string;
  /** Photo credits that must be shown (Google Maps authors). */
  credits?: string[];
};

type Theme = {
  colors: BrandPalette;
  page: string;
  text: string;
  muted: string;
  surface: string;
  border: string;
  band: string;
  heading: string;
  onPrimary: string;
  onSecondary: string;
  onAccent: string;
  radius: number;
  pill: number;
  classic: boolean;
  bold: boolean;
  dark: boolean;
};

function themeFor(input: PictureInput, plan: PagePlan): Theme {
  const source = input.brand.colors ?? input.content.palette ?? DEFAULT_COLORS;
  const colors = {
    primary: hex(source.primary, DEFAULT_COLORS.primary),
    secondary: hex(source.secondary, DEFAULT_COLORS.secondary),
    accent: hex(source.accent, DEFAULT_COLORS.accent),
  };
  const { style } = plan;
  const radius = style.corners === "sharp" ? 2 : style.corners === "round" ? 26 : 14;
  const surfaces =
    style.mode === "dark"
      ? { page: "#111111", text: "#f5f2ec", muted: "#b9b2a6", surface: "#1c1c1c", border: "#2c2c2c", band: "#181818" }
      : style.mode === "warm"
        ? { page: "#fbf6ee", text: "#3b2f2a", muted: "#7a6a5f", surface: "#ffffff", border: "#eadfce", band: "#f3eadb" }
        : { page: "#ffffff", text: "#0f172a", muted: "#5b6475", surface: "#f6f7f9", border: "#e5e7eb", band: "#f4f5f7" };
  // Headings use the brand color only when it reads on the page background.
  const brandReads = readableOn(colors.secondary) !== readableOn(surfaces.page);
  return {
    ...surfaces,
    colors,
    heading: style.mode === "dark" ? colors.accent : brandReads ? colors.secondary : surfaces.text,
    onPrimary: readableOn(colors.primary),
    onSecondary: readableOn(colors.secondary),
    onAccent: readableOn(colors.accent),
    radius,
    pill: style.corners === "sharp" ? 0 : style.corners === "round" ? 999 : 10,
    classic: style.type === "classic",
    bold: style.type === "bold",
    dark: style.mode === "dark",
  };
}

const row = (style: CSSProperties = {}): CSSProperties => ({ display: "flex", ...style });
const col = (style: CSSProperties = {}): CSSProperties => ({ display: "flex", flexDirection: "column", ...style });

/* ---------- Small pieces ---------- */

const ICONS = {
  cart: "M6 6h15l-1.5 9h-12z M6 6 5 3H2 M9 20a1 1 0 1 0 0.01 0 M18 20a1 1 0 1 0 0.01 0",
  calendar: "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4",
  clock: "M12 3a9 9 0 1 0 0.01 0 M12 7v5l3 3",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-1a6 6 0 0 1 12 0v1 M16 3a4 4 0 0 1 0 8 M22 21v-1a6 6 0 0 0-4-5.6",
  search: "M11 4a7 7 0 1 0 0.01 0 M21 21l-5-5",
  heart: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
  check: "M5 12l4 4 10-10",
  arrow: "M5 12h14 M13 6l6 6-6 6",
};

function Icon({ name, size = 24, color }: { name: keyof typeof ICONS; size?: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

function Photo({ src, width, height, radius, fallback, label }: { src?: string; width: number; height: number; radius: number; fallback: string; label?: string }) {
  if (!src)
    return (
      <div
        style={row({
          width,
          height,
          borderRadius: radius,
          background: `linear-gradient(135deg, ${fallback}, ${fallback}aa)`,
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "center",
          color: readableOn(fallback),
          fontSize: Math.min(64, height / 3),
          opacity: 0.9,
        })}
      >
        {label ? label.slice(0, 1).toUpperCase() : ""}
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img src={src} width={width} height={height} style={{ width, height, objectFit: "cover", borderRadius: radius, flexShrink: 0 }} />;
}

function Heading({ children, theme, size = 44, color, center = false }: { children: ReactNode; theme: Theme; size?: number; color?: string; center?: boolean }) {
  return (
    <div
      style={row({
        fontSize: theme.classic ? size * 0.72 : theme.bold ? size * 1.1 : size,
        letterSpacing: theme.classic ? 6 : -0.5,
        textTransform: theme.classic ? "uppercase" : "none",
        color: color ?? theme.heading,
        marginBottom: 18,
        justifyContent: center ? "center" : "flex-start",
      })}
    >
      {children}
    </div>
  );
}

function Kicker({ children, theme, color }: { children: ReactNode; theme: Theme; color?: string }) {
  return (
    <div style={row({ fontSize: 16, letterSpacing: 4, textTransform: "uppercase", color: color ?? theme.colors.primary, marginBottom: 12 })}>
      {children}
    </div>
  );
}

function Button({ label, theme, ghost = false, size = 22 }: { label: string; theme: Theme; ghost?: boolean; size?: number }) {
  return (
    <div style={row()}>
      <div
        style={row({
          padding: theme.classic ? "16px 36px" : "15px 30px",
          borderRadius: theme.pill,
          background: ghost ? "transparent" : theme.colors.accent,
          color: ghost ? theme.colors.accent : theme.onAccent,
          border: `2px solid ${theme.colors.accent}`,
          fontSize: theme.classic ? size - 4 : size,
          letterSpacing: theme.classic ? 4 : 0,
          textTransform: theme.classic ? "uppercase" : "none",
        })}
      >
        {label}
      </div>
    </div>
  );
}

function Field({ label, value, icon, theme, grow = false }: { label: string; value: string; icon: keyof typeof ICONS; theme: Theme; grow?: boolean }) {
  return (
    <div
      style={col({
        ...(grow ? { flex: 1 } : {}),
        flexShrink: 0,
        padding: "12px 18px",
        borderRadius: Math.min(theme.radius, 12),
        border: `1px solid ${theme.border}`,
        background: theme.dark ? "#141414" : "#ffffff",
      })}
    >
      <div style={row({ fontSize: 14, letterSpacing: 2, textTransform: "uppercase", color: theme.muted, marginBottom: 6 })}>{label}</div>
      <div style={row({ alignItems: "center", gap: 10, fontSize: 21, color: theme.text })}>
        <Icon name={icon} size={20} color={theme.colors.primary} />
        <div style={row()}>{value}</div>
      </div>
    </div>
  );
}

/* ---------- Header and hero ---------- */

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

const NAV_HEIGHT = 96;

function NavBar({ input, theme, plan, transparent = false }: { input: PictureInput; theme: Theme; plan: PagePlan; transparent?: boolean }) {
  const solid = theme.bold && !theme.dark;
  const color = transparent ? "#ffffff" : solid ? theme.onSecondary : theme.text;
  const background = transparent ? "transparent" : solid ? theme.colors.secondary : theme.page;
  return (
    <div
      style={row({
        height: NAV_HEIGHT,
        alignItems: "center",
        justifyContent: "space-between",
        padding: `0 ${PAD}px`,
        background,
        color,
        flexShrink: 0,
        position: "relative",
        borderBottom: transparent || solid ? "none" : `1px solid ${theme.border}`,
      })}
    >
      <div style={row({ alignItems: "center", gap: 16 })}>
        {input.brand.logo && (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img src={input.brand.logo} height={56} style={{ height: 56, maxWidth: 170, objectFit: "contain", background: "#fff", borderRadius: 10, padding: 5 }} />
        )}
        <div style={row({ fontSize: theme.classic ? 24 : 29, letterSpacing: theme.classic ? 6 : 0, textTransform: theme.classic ? "uppercase" : "none" })}>
          {clip(input.company.name, input.brand.logo ? 26 : 34)}
        </div>
      </div>
      <div style={row({ alignItems: "center", gap: 28, fontSize: 19, textTransform: theme.classic ? "uppercase" : "none", letterSpacing: theme.classic ? 3 : 0 })}>
        {[...plan.nav, "Contacto"].map((label) => (
          <div key={label} style={row({ opacity: 0.85 })}>
            {label}
          </div>
        ))}
        {plan.hasCart && (
          <div style={row({ alignItems: "center", gap: 14 })}>
            <Icon name="search" size={24} color={color} />
            <div style={row({ position: "relative", width: 34, height: 30 })}>
              <Icon name="cart" size={28} color={color} />
              <div
                style={row({
                  position: "absolute",
                  top: -8,
                  right: -6,
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  background: theme.colors.accent,
                  color: theme.onAccent,
                  fontSize: 13,
                  alignItems: "center",
                  justifyContent: "center",
                })}
              >
                2
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function heroHeight(plan: PagePlan) {
  if (plan.style.hero === "split") return NAV_HEIGHT + 600;
  if (plan.style.hero === "banner") return NAV_HEIGHT + 340 + 440 + 48;
  return 700;
}

function Hero({ input, theme, plan }: { input: PictureInput; theme: Theme; plan: PagePlan }) {
  const { content } = input;
  const hint = clip(content.cta_hint, 70);
  if (plan.style.hero === "split") {
    return (
      <div style={col({ flexShrink: 0 })}>
        <NavBar input={input} theme={theme} plan={plan} />
        <div style={row({ height: 600 })}>
          <div style={col({ width: 600, justifyContent: "center", padding: `0 ${PAD}px`, background: theme.colors.primary, color: theme.onPrimary })}>
            {input.company.city && <Kicker theme={theme} color={theme.onPrimary}>{clip(input.company.city, 30)}</Kicker>}
            <div style={row({ fontSize: theme.bold ? 60 : 54, lineHeight: 1.08, marginBottom: 22, letterSpacing: -1 })}>{clip(content.tagline, 60)}</div>
            <div style={row({ fontSize: 23, lineHeight: 1.5, marginBottom: 34, opacity: 0.92 })}>{clip(content.hero_text, 170)}</div>
            <Button label={clip(content.cta_label, 28)} theme={theme} />
            {hint && <div style={row({ fontSize: 17, marginTop: 14, opacity: 0.8 })}>{hint}</div>}
          </div>
          <Photo src={plan.hero} width={600} height={600} radius={0} fallback={theme.colors.secondary} />
        </div>
      </div>
    );
  }
  if (plan.style.hero === "banner") {
    return (
      <div style={col({ flexShrink: 0 })}>
        <NavBar input={input} theme={theme} plan={plan} />
        <div style={col({ height: 340, justifyContent: "center", padding: `0 ${PAD}px` })}>
          <Kicker theme={theme}>{clip(input.company.city ?? input.company.name, 40)}</Kicker>
          <div style={row({ fontSize: theme.bold ? 72 : 64, lineHeight: 1.05, letterSpacing: -2, color: theme.text, maxWidth: 1000, marginBottom: 24 })}>
            {clip(content.tagline, 60)}
          </div>
          <div style={row({ alignItems: "center", gap: 40 })}>
            <div style={row({ fontSize: 23, lineHeight: 1.5, color: theme.muted, maxWidth: 640 })}>{clip(content.hero_text, 160)}</div>
            <Button label={clip(content.cta_label, 28)} theme={theme} />
          </div>
        </div>
        <div style={row({ padding: `0 ${PAD}px 48px` })}>
          <Photo src={plan.hero} width={WIDTH - PAD * 2} height={440} radius={theme.radius} fallback={theme.colors.primary} />
        </div>
      </div>
    );
  }
  const centered = plan.style.hero === "centered";
  const height = heroHeight(plan);
  return (
    <div style={col({ position: "relative", height, color: "#fff", flexShrink: 0, background: `linear-gradient(135deg, ${theme.colors.primary}, ${theme.colors.secondary})` })}>
      {plan.hero && (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img src={plan.hero} width={WIDTH} height={height} style={{ position: "absolute", top: 0, left: 0, width: WIDTH, height, objectFit: "cover" }} />
      )}
      <div
        style={row({
          position: "absolute",
          top: 0,
          left: 0,
          width: WIDTH,
          height,
          background: centered ? "rgba(0,0,0,0.55)" : "linear-gradient(90deg, rgba(0,0,0,0.8), rgba(0,0,0,0.12))",
        })}
      />
      <NavBar input={input} theme={theme} plan={plan} transparent />
      <div style={col({ flex: 1, justifyContent: "center", alignItems: centered ? "center" : "flex-start", padding: `0 ${PAD}px 60px`, position: "relative" })}>
        {theme.classic && <div style={row({ width: 60, height: 2, background: theme.colors.accent, marginBottom: 28 })} />}
        <div
          style={row({
            fontSize: theme.classic ? 54 : theme.bold ? 72 : 64,
            lineHeight: 1.1,
            maxWidth: centered ? 960 : 780,
            marginBottom: 22,
            letterSpacing: theme.classic ? 4 : -1,
            textTransform: theme.classic ? "uppercase" : "none",
            textAlign: centered ? "center" : "left",
            justifyContent: centered ? "center" : "flex-start",
          })}
        >
          {clip(content.tagline, 64)}
        </div>
        <div style={row({ fontSize: 25, lineHeight: 1.5, maxWidth: 720, marginBottom: 34, opacity: 0.92, textAlign: centered ? "center" : "left", justifyContent: centered ? "center" : "flex-start" })}>
          {clip(content.hero_text, 180)}
        </div>
        <Button label={clip(content.cta_label, 28)} theme={theme} ghost={centered} />
        {hint && <div style={row({ fontSize: 17, marginTop: 14, opacity: 0.8 })}>{hint}</div>}
      </div>
    </div>
  );
}

/* ---------- Blocks ---------- */

type Block = { height: number; node: ReactNode };

function aboutBlock(input: PictureInput, theme: Theme, plan: PagePlan, reverse: boolean): Block {
  const text = (
    <div style={col({ flex: 1 })}>
      <Kicker theme={theme}>Nosotros</Kicker>
      <Heading theme={theme}>{clip(`Sobre ${input.company.name}`, 38)}</Heading>
      <div style={row({ fontSize: 22, lineHeight: 1.6, color: theme.muted })}>{clip(input.content.about, 400)}</div>
    </div>
  );
  const picture = <Photo src={plan.about} width={470} height={360} radius={theme.radius} fallback={theme.colors.accent} />;
  return {
    height: 504,
    node: (
      <div key="about" style={row({ height: 504, gap: 56, padding: `0 ${PAD}px`, alignItems: "center", flexShrink: 0 })}>
        {reverse ? picture : text}
        {reverse ? text : picture}
      </div>
    ),
  };
}

function highlightsBlock(input: PictureInput, theme: Theme): Block {
  const items = input.content.highlights.slice(0, 3);
  const card = (item: { title: string; text: string }, index: number) => {
    if (theme.classic) {
      return (
        <div key={index} style={col({ flex: 1, borderTop: `1px solid ${theme.colors.accent}`, padding: "30px 8px" })}>
          <div style={row({ fontSize: 40, color: theme.colors.accent, marginBottom: 14 })}>{`0${index + 1}`}</div>
          <div style={row({ fontSize: 22, letterSpacing: 3, textTransform: "uppercase", marginBottom: 10 })}>{clip(item.title, 34)}</div>
          <div style={row({ fontSize: 19, lineHeight: 1.55, color: theme.muted })}>{clip(item.text, 130)}</div>
        </div>
      );
    }
    if (theme.bold) {
      const background = [theme.colors.primary, theme.colors.secondary, theme.colors.accent][index];
      return (
        <div key={index} style={col({ flex: 1, padding: 30, borderRadius: theme.radius, background, color: readableOn(background) })}>
          <div style={row({ fontSize: 27, marginBottom: 12 })}>{clip(item.title, 34)}</div>
          <div style={row({ fontSize: 20, lineHeight: 1.5, opacity: 0.92 })}>{clip(item.text, 130)}</div>
        </div>
      );
    }
    return (
      <div key={index} style={col({ flex: 1, padding: 30, borderRadius: theme.radius, background: theme.dark ? theme.surface : "#ffffff", border: `1px solid ${theme.border}` })}>
        <div style={row({ width: 46, height: 46, borderRadius: 23, background: theme.colors.primary, alignItems: "center", justifyContent: "center", marginBottom: 18 })}>
          <Icon name="check" size={24} color={theme.onPrimary} />
        </div>
        <div style={row({ fontSize: 26, color: theme.heading, marginBottom: 10 })}>{clip(item.title, 34)}</div>
        <div style={row({ fontSize: 20, lineHeight: 1.5, color: theme.muted })}>{clip(item.text, 130)}</div>
      </div>
    );
  };
  return {
    height: 420,
    node: (
      <div key="highlights" style={col({ height: 420, justifyContent: "center", padding: `0 ${PAD}px`, background: theme.band, flexShrink: 0 })}>
        <Heading theme={theme}>Qué ofrecemos</Heading>
        <div style={row({ gap: 24, marginTop: 8 })}>{items.map(card)}</div>
      </div>
    ),
  };
}

function menuBlock(theme: Theme, plan: PagePlan): Block {
  const items = plan.catalog.slice(0, 10);
  const rows = Math.ceil(items.length / 2);
  const height = 190 + rows * 104;
  const columns = [items.filter((_, index) => index % 2 === 0), items.filter((_, index) => index % 2 === 1)];
  const entry = (item: CatalogItem, index: number) => (
    <div key={index} style={col({ height: 104, justifyContent: "center" })}>
      {item.group && <div style={row({ fontSize: 13, letterSpacing: 3, textTransform: "uppercase", color: theme.colors.primary, marginBottom: 4 })}>{clip(item.group, 30)}</div>}
      <div style={row({ alignItems: "flex-end", gap: 10 })}>
        <div style={row({ fontSize: 24, color: theme.text })}>{clip(item.name, 34)}</div>
        <div style={row({ flex: 1, borderBottom: `2px dashed ${theme.border}`, marginBottom: 7 })} />
      </div>
      <div style={row({ fontSize: 18, color: theme.muted, marginTop: 4 })}>{clip(item.text, 70)}</div>
    </div>
  );
  return {
    height,
    node: (
      <div key="menu" style={col({ height, padding: `64px ${PAD}px 40px`, background: theme.band, flexShrink: 0 })}>
        <Kicker theme={theme}>Carta</Kicker>
        <Heading theme={theme}>{clip(plan.catalogTitle || "Nuestra carta", 40)}</Heading>
        <div style={row({ gap: 64 })}>
          {columns.map((list, index) => (
            <div key={index} style={col({ flex: 1 })}>
              {list.map(entry)}
            </div>
          ))}
        </div>
      </div>
    ),
  };
}

function bookingBlock(input: PictureInput, theme: Theme, plan: PagePlan): Block {
  const lodging = plan.businessType === "alojamiento";
  const fields = lodging
    ? [
        { label: "Entrada", value: "Vie 12", icon: "calendar" as const },
        { label: "Salida", value: "Dom 14", icon: "calendar" as const },
        { label: "Huéspedes", value: "2 adultos", icon: "users" as const },
      ]
    : [
        { label: "Día", value: "Sábado 13", icon: "calendar" as const },
        { label: "Hora", value: "21:30", icon: "clock" as const },
        { label: "Personas", value: "4", icon: "users" as const },
      ];
  const background = theme.dark ? theme.surface : theme.colors.secondary;
  const color = readableOn(background);
  return {
    height: 300,
    node: (
      <div key="booking" style={col({ height: 300, justifyContent: "center", padding: `0 ${PAD}px`, background, color, flexShrink: 0 })}>
        <Heading theme={theme} color={theme.dark ? theme.colors.accent : color} size={38}>
          {lodging ? "Consulta disponibilidad" : "Reserva tu mesa"}
        </Heading>
        <div style={row({ gap: 16, alignItems: "stretch", padding: 16, borderRadius: theme.radius, background: theme.dark ? "#101010" : "#ffffff" })}>
          {fields.map((field) => (
            <Field key={field.label} label={field.label} value={field.value} icon={field.icon} theme={theme} grow />
          ))}
          <div style={row({ alignItems: "center" })}>
            <Button label={lodging ? "Ver disponibilidad" : clip(input.content.cta_label || "Reservar", 22)} theme={theme} />
          </div>
        </div>
      </div>
    ),
  };
}

function productsBlock(theme: Theme, plan: PagePlan): Block {
  const items = plan.catalog.slice(0, plan.catalog.length >= 8 ? 8 : 4);
  const rows = Math.ceil(items.length / 4);
  const height = 230 + rows * 440;
  const groups = [...new Set(plan.catalog.map((item) => item.group).filter(Boolean))].slice(0, 5);
  const cardWidth = Math.floor((WIDTH - PAD * 2 - 24 * 3) / 4);
  return {
    height,
    node: (
      <div key="products" style={col({ height, padding: `60px ${PAD}px 40px`, flexShrink: 0 })}>
        <div style={row({ justifyContent: "space-between", alignItems: "flex-end" })}>
          <div style={col()}>
            <Kicker theme={theme}>Compra online</Kicker>
            <Heading theme={theme}>{clip(plan.catalogTitle || "Tienda online", 40)}</Heading>
          </div>
          <div style={row({ gap: 10, marginBottom: 22 })}>
            {["Todo", ...groups].map((group, index) => (
              <div
                key={group}
                style={row({
                  padding: "8px 18px",
                  borderRadius: theme.pill,
                  fontSize: 17,
                  background: index === 0 ? theme.colors.primary : "transparent",
                  color: index === 0 ? theme.onPrimary : theme.text,
                  border: `1px solid ${index === 0 ? theme.colors.primary : theme.border}`,
                })}
              >
                {clip(group, 18)}
              </div>
            ))}
          </div>
        </div>
        <div style={row({ flexWrap: "wrap", gap: 24, marginTop: 8 })}>
          {items.map((item, index) => (
            <div key={index} style={col({ width: cardWidth, height: 416, borderRadius: theme.radius, background: theme.dark ? theme.surface : "#ffffff", border: `1px solid ${theme.border}` })}>
              <div style={row({ position: "relative" })}>
                <Photo src={item.photo} width={cardWidth} height={230} radius={theme.radius} fallback={[theme.colors.primary, theme.colors.secondary][index % 2]} label={item.name} />
                <div style={row({ position: "absolute", top: 12, right: 12, width: 40, height: 40, borderRadius: 20, background: "#ffffff", alignItems: "center", justifyContent: "center" })}>
                  <Icon name="heart" size={20} color={theme.colors.primary} />
                </div>
              </div>
              <div style={col({ padding: "16px 18px", flex: 1 })}>
                {item.group && <div style={row({ fontSize: 13, letterSpacing: 2, textTransform: "uppercase", color: theme.muted, marginBottom: 4 })}>{clip(item.group, 22)}</div>}
                <div style={row({ fontSize: 21, color: theme.text, marginBottom: 6 })}>{clip(item.name, 30)}</div>
                <div style={row({ fontSize: 16, lineHeight: 1.4, color: theme.muted, flex: 1 })}>{clip(item.text, 58)}</div>
                <div style={row({ alignItems: "center", justifyContent: "center", gap: 8, padding: "10px 0", borderRadius: theme.pill, background: theme.colors.accent, color: theme.onAccent, fontSize: 17 })}>
                  <Icon name="cart" size={18} color={theme.onAccent} />
                  <div style={row()}>Añadir al carrito</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  };
}

function servicesBlock(input: PictureInput, theme: Theme, plan: PagePlan): Block {
  const items = plan.catalog.slice(0, 6);
  const rows = Math.ceil(items.length / 3);
  const height = 200 + rows * 214;
  const link = plan.sections.includes("appointment") ? "Pedir cita" : plan.sections.includes("quote") ? "Pedir presupuesto" : "Más información";
  return {
    height,
    node: (
      <div key="services" style={col({ height, padding: `60px ${PAD}px 40px`, background: theme.band, flexShrink: 0 })}>
        <Kicker theme={theme}>{clip(input.company.name, 40)}</Kicker>
        <Heading theme={theme}>{clip(plan.catalogTitle || "Servicios", 40)}</Heading>
        <div style={row({ flexWrap: "wrap", gap: 24 })}>
          {items.map((item, index) => (
            <div
              key={index}
              style={col({
                width: Math.floor((WIDTH - PAD * 2 - 48) / 3),
                height: 190,
                padding: 26,
                borderRadius: theme.radius,
                background: theme.dark ? theme.surface : "#ffffff",
                border: `1px solid ${theme.border}`,
              })}
            >
              <div style={row({ width: 36, height: 4, borderRadius: 2, background: theme.colors.primary, marginBottom: 16 })} />
              <div style={row({ fontSize: 23, color: theme.heading, marginBottom: 8 })}>{clip(item.name, 30)}</div>
              <div style={row({ fontSize: 18, lineHeight: 1.45, color: theme.muted, flex: 1 })}>{clip(item.text, 90)}</div>
              <div style={row({ alignItems: "center", gap: 8, fontSize: 17, color: theme.colors.primary })}>
                <div style={row()}>{link}</div>
                <Icon name="arrow" size={18} color={theme.colors.primary} />
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  };
}

function appointmentBlock(input: PictureInput, theme: Theme, plan: PagePlan): Block {
  const days = [
    ["Lun", "15"],
    ["Mar", "16"],
    ["Mié", "17"],
    ["Jue", "18"],
    ["Vie", "19"],
    ["Sáb", "20"],
  ];
  const slots = ["10:00", "10:30", "11:30", "12:00", "17:00", "17:30", "18:30", "19:00"];
  const busy = new Set(["10:30", "12:00", "18:30"]);
  const service = plan.catalog[0]?.name ?? "Elige un servicio";
  return {
    height: 560,
    node: (
      <div key="appointment" style={row({ height: 560, padding: `0 ${PAD}px`, gap: 56, alignItems: "center", flexShrink: 0 })}>
        <div style={col({ flex: 1 })}>
          <Kicker theme={theme}>Cita online</Kicker>
          <Heading theme={theme}>Reserva tu cita en un minuto</Heading>
          <div style={row({ fontSize: 22, lineHeight: 1.55, color: theme.muted, marginBottom: 26 })}>
            {clip(input.content.cta_hint || "Elige el servicio, el día y la hora que mejor te vengan y recibe la confirmación al momento.", 150)}
          </div>
          {["Confirmación inmediata", "Recordatorio antes de tu cita", "Cambia o cancela cuando quieras"].map((text) => (
            <div key={text} style={row({ alignItems: "center", gap: 12, fontSize: 20, color: theme.text, marginBottom: 10 })}>
              <Icon name="check" size={22} color={theme.colors.primary} />
              <div style={row()}>{text}</div>
            </div>
          ))}
        </div>
        <div style={col({ width: 540, padding: 30, borderRadius: theme.radius, background: theme.dark ? theme.surface : "#ffffff", border: `1px solid ${theme.border}`, boxShadow: "0 20px 50px rgba(0,0,0,0.12)" })}>
          <Field label="Servicio" value={clip(service, 30)} icon="check" theme={theme} />
          <div style={row({ gap: 8, marginTop: 18 })}>
            {days.map(([day, number], index) => (
              <div
                key={day}
                style={col({
                  flex: 1,
                  alignItems: "center",
                  padding: "10px 0",
                  borderRadius: Math.min(theme.radius, 12),
                  background: index === 2 ? theme.colors.primary : "transparent",
                  color: index === 2 ? theme.onPrimary : theme.text,
                  border: `1px solid ${index === 2 ? theme.colors.primary : theme.border}`,
                })}
              >
                <div style={row({ fontSize: 14, opacity: 0.8 })}>{day}</div>
                <div style={row({ fontSize: 22 })}>{number}</div>
              </div>
            ))}
          </div>
          <div style={row({ flexWrap: "wrap", gap: 8, marginTop: 16, marginBottom: 20 })}>
            {slots.map((slot) => (
              <div
                key={slot}
                style={row({
                  width: 113,
                  justifyContent: "center",
                  padding: "9px 0",
                  borderRadius: Math.min(theme.radius, 10),
                  fontSize: 17,
                  border: `1px solid ${slot === "17:30" ? theme.colors.accent : theme.border}`,
                  background: slot === "17:30" ? theme.colors.accent : "transparent",
                  color: slot === "17:30" ? theme.onAccent : busy.has(slot) ? theme.border : theme.text,
                  textDecoration: busy.has(slot) ? "line-through" : "none",
                })}
              >
                {slot}
              </div>
            ))}
          </div>
          <Button label={clip(input.content.cta_label || "Pedir cita", 26)} theme={theme} />
        </div>
      </div>
    ),
  };
}

function roomsBlock(theme: Theme, plan: PagePlan): Block {
  const items = plan.catalog.slice(0, 3);
  const width = Math.floor((WIDTH - PAD * 2 - 48) / 3);
  return {
    height: 640,
    node: (
      <div key="rooms" style={col({ height: 640, padding: `60px ${PAD}px 40px`, background: theme.band, flexShrink: 0 })}>
        <Kicker theme={theme}>Alojamiento</Kicker>
        <Heading theme={theme}>{clip(plan.catalogTitle || "Habitaciones", 40)}</Heading>
        <div style={row({ gap: 24 })}>
          {items.map((item, index) => (
            <div key={index} style={col({ width, height: 420, borderRadius: theme.radius, background: theme.dark ? theme.surface : "#ffffff" })}>
              <Photo src={item.photo} width={width} height={240} radius={theme.radius} fallback={theme.colors.primary} label={item.name} />
              <div style={col({ padding: "18px 22px", flex: 1 })}>
                <div style={row({ fontSize: 23, color: theme.heading, marginBottom: 6 })}>{clip(item.name, 30)}</div>
                <div style={row({ fontSize: 17, lineHeight: 1.45, color: theme.muted, flex: 1 })}>{clip(item.text, 80)}</div>
                <div style={row({ alignItems: "center", gap: 8, fontSize: 18, color: theme.colors.primary })}>
                  <div style={row()}>Ver disponibilidad</div>
                  <Icon name="arrow" size={18} color={theme.colors.primary} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  };
}

function quoteBlock(input: PictureInput, theme: Theme, plan: PagePlan): Block {
  const need = plan.catalog[0]?.name ?? "Cuéntanos qué necesitas";
  return {
    height: 520,
    node: (
      <div key="quote" style={row({ height: 520, padding: `0 ${PAD}px`, gap: 56, alignItems: "center", flexShrink: 0 })}>
        <div style={col({ flex: 1 })}>
          <Kicker theme={theme}>Sin compromiso</Kicker>
          <Heading theme={theme}>Pide tu presupuesto</Heading>
          <div style={row({ fontSize: 22, lineHeight: 1.55, color: theme.muted, marginBottom: 24 })}>
            {clip(input.content.cta_hint || "Te respondemos en menos de 24 horas con un presupuesto claro y sin sorpresas.", 150)}
          </div>
          {["Respuesta en 24 h", "Presupuesto detallado", "Atención cercana"].map((text) => (
            <div key={text} style={row({ alignItems: "center", gap: 12, fontSize: 20, color: theme.text, marginBottom: 10 })}>
              <Icon name="check" size={22} color={theme.colors.primary} />
              <div style={row()}>{text}</div>
            </div>
          ))}
        </div>
        <div style={col({ width: 520, gap: 14, padding: 30, borderRadius: theme.radius, background: theme.dark ? theme.surface : "#ffffff", border: `1px solid ${theme.border}`, boxShadow: "0 20px 50px rgba(0,0,0,0.12)" })}>
          <Field label="Nombre" value="Tu nombre" icon="users" theme={theme} />
          <Field label="Teléfono" value="600 000 000" icon="clock" theme={theme} />
          <Field label="Qué necesitas" value={clip(need, 30)} icon="check" theme={theme} />
          <Button label="Pedir presupuesto" theme={theme} />
        </div>
      </div>
    ),
  };
}

function galleryBlock(theme: Theme, plan: PagePlan): Block {
  const photos = plan.gallery.slice(0, 3);
  const inner = WIDTH - PAD * 2;
  const mosaic = theme.bold && photos.length >= 3;
  const photoHeight = mosaic ? 456 : photos.length === 1 ? 420 : 300;
  const height = 130 + photoHeight + 64;
  let content: ReactNode;
  if (mosaic) {
    const big = Math.round(inner * 0.58);
    const small = inner - big - 16;
    content = (
      <div style={row({ gap: 16 })}>
        <Photo src={photos[0]} width={big} height={456} radius={theme.radius} fallback={theme.colors.primary} />
        <div style={col({ gap: 16 })}>
          <Photo src={photos[1]} width={small} height={220} radius={theme.radius} fallback={theme.colors.primary} />
          <Photo src={photos[2]} width={small} height={220} radius={theme.radius} fallback={theme.colors.primary} />
        </div>
      </div>
    );
  } else {
    const width = Math.floor((inner - 16 * (photos.length - 1)) / photos.length);
    content = (
      <div style={row({ gap: 16 })}>
        {photos.map((photo, index) => (
          <Photo key={index} src={photo} width={width} height={photoHeight} radius={theme.radius} fallback={theme.colors.primary} />
        ))}
      </div>
    );
  }
  return {
    height,
    node: (
      <div key="gallery" style={col({ height, padding: `56px ${PAD}px 64px`, flexShrink: 0 })}>
        <Heading theme={theme} size={36}>Galería</Heading>
        {content}
      </div>
    ),
  };
}

const CONTACT_HEIGHT = 380;

function contactBlock(input: PictureInput, theme: Theme): Block {
  const place = [input.company.address, input.company.city].filter(Boolean).join(", ");
  const boxes = [
    place ? { label: "Dónde estamos", value: clip(place, 60) } : null,
    input.company.phone ? { label: "Teléfono", value: input.company.phone } : null,
    input.company.email ? { label: "Email", value: clip(input.company.email, 36) } : null,
  ].filter((box): box is { label: string; value: string } => Boolean(box));
  const background = theme.dark ? "#000000" : theme.colors.primary;
  const color = readableOn(background);
  return {
    height: CONTACT_HEIGHT,
    node: (
      <div key="contact" style={col({ height: CONTACT_HEIGHT, justifyContent: "center", padding: `0 ${PAD}px`, background, color, flexShrink: 0 })}>
        <Heading theme={theme} color={theme.dark ? theme.colors.accent : color}>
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
        <Button label={clip(input.content.cta_label, 28)} theme={theme} ghost={theme.dark} />
      </div>
    ),
  };
}

const FOOTER_HEIGHT = 56;

function footerBlock(input: PictureInput, theme: Theme): Block {
  const notes = [`Vista previa de propuesta: no es la web real de ${clip(input.company.name, 36)}`];
  if (input.brand.generatedCount) notes.push("algunas fotos son ejemplos generados con IA");
  if (input.credits?.length) notes.push(`Fotos: Google Maps (${clip(input.credits.join(", "), 80)})`);
  return {
    height: FOOTER_HEIGHT,
    node: (
      <div
        key="footer"
        style={row({ height: FOOTER_HEIGHT, alignItems: "center", justifyContent: "center", padding: "0 32px", background: theme.colors.secondary, color: theme.onSecondary, fontSize: 16, flexShrink: 0 })}
      >
        {clip(notes.join(" · "), 170)}
      </div>
    ),
  };
}

/** Plans the page for this business (blocks, order, photos) and returns its blocks. */
export function previewBlocks(input: PictureInput) {
  const businessType = businessTypeOf(input.content, input.company.sector_id ?? null, input.company.sector ?? null);
  const plan = planPage(input.content, input.brand.photos, businessType);
  const theme = themeFor(input, plan);
  const blocks: Block[] = [{ height: 58, node: <BrowserBar key="bar" slug={input.slug} /> }, { height: heroHeight(plan), node: <Hero key="hero" input={input} theme={theme} plan={plan} /> }];
  let aboutCount = 0;
  for (const section of plan.sections) {
    switch (section) {
      case "about":
        blocks.push(aboutBlock(input, theme, plan, plan.style.mode !== "light" || aboutCount++ % 2 === 1));
        break;
      case "highlights":
        blocks.push(highlightsBlock(input, theme));
        break;
      case "menu":
        blocks.push(menuBlock(theme, plan));
        break;
      case "booking":
        blocks.push(bookingBlock(input, theme, plan));
        break;
      case "products":
        blocks.push(productsBlock(theme, plan));
        break;
      case "services":
        blocks.push(servicesBlock(input, theme, plan));
        break;
      case "appointment":
        blocks.push(appointmentBlock(input, theme, plan));
        break;
      case "rooms":
        blocks.push(roomsBlock(theme, plan));
        break;
      case "quote":
        blocks.push(quoteBlock(input, theme, plan));
        break;
      case "gallery":
        blocks.push(galleryBlock(theme, plan));
        break;
    }
  }
  blocks.push(contactBlock(input, theme), footerBlock(input, theme));
  return { plan, theme, blocks, height: blocks.reduce((sum, block) => sum + block.height, 0) };
}

/** The website preview ("cómo quedaría su web") as one PNG, rendered with next/og. */
export function renderPreviewPicture(input: PictureInput) {
  const { theme, blocks, height } = previewBlocks(input);
  // Every block has a fixed height, so the canvas fits the content exactly.
  return new ImageResponse(
    (
      <div style={col({ width: WIDTH, height, background: theme.page, color: theme.text, fontSize: 22 })}>
        {blocks.map((block) => block.node)}
      </div>
    ),
    { width: WIDTH, height },
  );
}
