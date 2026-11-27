import type { Sector } from "@/lib/domain/sectors";
import type { Signal } from "@/lib/domain/signals";

export type WebsiteFetchResult =
  | { ok: true; finalUrl: string; status: number; html: string; lastModified: string | null }
  | { ok: false; reason: "unreachable" | "blocked" | "timeout" | "http_error"; status?: number; detail: string };

export type WebsiteAnalysis = {
  signals: Signal[];
  emails: string[];
  phones: string[];
  socials: string[];
  reachable: boolean;
};

const SOURCE = "website_check";

const ECOMMERCE_PATTERNS = /woocommerce|shopify|prestashop|magento|add[-_]to[-_]cart|\/carrito|\/cart\b|\/tienda\b|tienda online|comprar ahora|añadir al carrito/i;
const BOOKING_PATTERNS = /reserv(a|ar|as)|booking|cita previa|pedir cita|calendly|thefork|eltenedor|covermanager|booksy|treatwell|simplybook|doctoralia/i;
const SOCIAL_LINK = /https?:\/\/(?:www\.)?(?:facebook|instagram|tiktok|linkedin|twitter|x|youtube)\.com\/[^\s"'<>]+/gi;
const EMAIL_LINK = /mailto:([^"'?>\s]+@[^"'?>\s]+)/gi;
const PHONE_LINK = /tel:([+\d\s().-]{6,})/gi;

function unique(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function latestCopyrightYear(html: string): number | null {
  const text = html.replace(/<[^>]+>/g, " ");
  const matches = [...text.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?((?:19|20)\d{2})/gi)];
  if (matches.length === 0) return null;
  return Math.max(...matches.map((match) => Number(match[1])));
}

export function analyzeWebsite(
  result: WebsiteFetchResult,
  traits: Sector["traits"],
  now: Date = new Date(),
): WebsiteAnalysis {
  const checkedOn = now.toISOString().slice(0, 10);

  if (!result.ok) {
    if (result.reason === "blocked") {
      return { signals: [], emails: [], phones: [], socials: [], reachable: false };
    }
    const unreachable = result.reason !== "http_error";
    return {
      reachable: false,
      emails: [],
      phones: [],
      socials: [],
      signals: [
        {
          code: unreachable ? "website_unreachable" : "maintenance_need",
          label: unreachable ? "La web no responde" : `La web devuelve error ${result.status}`,
          kind: "fact",
          evidence: `Comprobado el ${checkedOn}: ${result.detail}.`,
          source: SOURCE,
          strength: 1,
        },
        {
          code: "maintenance_need",
          label: "Web caída o con errores",
          kind: "inference",
          evidence: "Una web que no carga suele indicar dominio caducado, hosting caído o falta de mantenimiento.",
          source: SOURCE,
          strength: 0.9,
        },
        ...(unreachable
          ? [
              {
                code: "possibly_inactive" as const,
                label: "Posiblemente inactiva",
                kind: "inference" as const,
                evidence: "Su web no responde; el negocio podría haber cerrado. Confírmalo antes de descartarlo.",
                source: SOURCE,
                strength: 0.5,
              },
            ]
          : []),
      ],
    };
  }

  const { html, finalUrl } = result;
  const signals: Signal[] = [];
  const head = html.slice(0, 200_000);

  if (finalUrl.startsWith("http://")) {
    signals.push({
      code: "no_https",
      label: "Sin HTTPS",
      kind: "fact",
      evidence: `La web se sirve sin cifrado (${new URL(finalUrl).host}). Los navegadores la marcan como "no segura".`,
      source: SOURCE,
      strength: 1,
    });
  }

  if (!/<meta[^>]+name=["']?viewport["']?/i.test(head)) {
    signals.push({
      code: "mobile_issues",
      label: "No adaptada a móvil",
      kind: "fact",
      evidence: "La portada no declara la etiqueta meta viewport, necesaria para verse bien en móviles.",
      source: SOURCE,
      strength: 0.9,
    });
  }

  if (/\.swf\b|<embed[^>]+flash|<frameset/i.test(head)) {
    signals.push({
      code: "outdated_website",
      label: "Tecnología obsoleta (Flash o frames)",
      kind: "fact",
      evidence: "La portada usa Flash o frames, que los navegadores actuales ya no admiten.",
      source: SOURCE,
      strength: 1,
    });
  }

  const year = latestCopyrightYear(html);
  const currentYear = now.getFullYear();
  if (year && currentYear - year >= 3) {
    signals.push({
      code: "outdated_website",
      label: "Web desactualizada",
      kind: "inference",
      evidence: `El aviso de copyright más reciente es de ${year}.`,
      source: SOURCE,
      strength: Math.min(1, 0.5 + (currentYear - year - 3) * 0.1),
    });
  }

  const jquery = head.match(/jquery[.-]?(1\.\d+)/i);
  const generator = head.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)/i)?.[1];
  const oldWordPress = generator?.match(/WordPress\s+([1-4])\./i);
  if (jquery || oldWordPress) {
    signals.push({
      code: "outdated_website",
      label: "Componentes antiguos",
      kind: "inference",
      evidence: oldWordPress ? `Generador declarado: ${generator}.` : `Usa jQuery ${jquery?.[1]}, una versión muy antigua.`,
      source: SOURCE,
      strength: 0.6,
    });
  }

  if (traits.includes("ecommerce") && !ECOMMERCE_PATTERNS.test(html)) {
    signals.push({
      code: "ecommerce_need",
      label: "Sin tienda online",
      kind: "inference",
      evidence: "Por su sector podría vender online y la portada no muestra tienda ni carrito.",
      source: SOURCE,
      strength: 0.7,
    });
  }

  if ((traits.includes("bookings") || traits.includes("appointments")) && !BOOKING_PATTERNS.test(html)) {
    signals.push({
      code: "process_improvement",
      label: "Sin reservas o citas online",
      kind: "inference",
      evidence: "Su actividad funciona con reservas o citas y la portada no ofrece reservarlas online.",
      source: SOURCE,
      strength: 0.7,
    });
    signals.push({
      code: "app_need",
      label: "Gestión de reservas o citas",
      kind: "inference",
      evidence: "Una app web de reservas o citas podría ahorrarle llamadas y gestión manual.",
      source: SOURCE,
      strength: 0.5,
    });
  }

  return {
    reachable: true,
    signals,
    emails: unique([...html.matchAll(EMAIL_LINK)].map((match) => decodeURIComponent(match[1]).toLowerCase())).slice(0, 3),
    phones: unique([...html.matchAll(PHONE_LINK)].map((match) => match[1].replace(/[^\d+]/g, ""))).slice(0, 3),
    socials: unique([...html.matchAll(SOCIAL_LINK)].map((match) => match[0].replace(/[)"',;]+$/, ""))).slice(0, 5),
  };
}
