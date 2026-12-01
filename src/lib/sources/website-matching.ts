/** Pure helpers for website discovery (no network), shared with the tests. */

const STOP_WORDS = new Set(["el", "la", "los", "las", "de", "del", "y", "e", "en", "al", "a", "the", "and", "san", "santa"]);

/** Words describing the kind of business: often missing from the domain. */
const TYPE_WORDS = new Set([
  "bar", "bares", "cafe", "cafeteria", "restaurante", "rest", "tabanco", "cerveceria", "pizzeria", "meson", "venta",
  "taberna", "bodega", "bodegas", "peluqueria", "hotel", "hostal", "clinica", "taller", "talleres", "asesoria",
  "gimnasio", "academia", "tienda", "pub", "freiduria", "heladeria", "churreria", "marisqueria", "asador",
  "pasteleria", "panaderia", "farmacia", "optica", "inmobiliaria", "abogados", "estetica", "centro",
]);

export function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " y ")
    .replace(/[^a-z0-9ñ]+/g, " ")
    .replace(/ñ/g, "n")
    .trim();
}

function words(value: string) {
  return normalizeText(value).split(" ").filter(Boolean);
}

/** Up to six hosts derived from the name, most specific first: "Tabanco El Pasaje" -> tabancoelpasaje.es, elpasaje.es… */
export function domainCandidates(name: string): string[] {
  const all = words(name);
  const slugs = [
    all.join(""),
    all.filter((word) => !TYPE_WORDS.has(word)).join(""),
    all.filter((word) => !TYPE_WORDS.has(word) && !STOP_WORDS.has(word)).join(""),
    all.join("-"),
  ];
  const valid = [...new Set(slugs)].filter((slug) => /^[a-z0-9-]{5,40}$/.test(slug) && !/^-|-$/.test(slug));
  return valid.flatMap((slug) => [`${slug}.es`, `${slug}.com`]).slice(0, 6);
}

/** Distinctive tokens of the name that the homepage must contain. */
export function nameTokens(name: string) {
  const all = words(name).filter((word) => !STOP_WORDS.has(word) && word.length >= 3);
  const distinctive = all.filter((word) => !TYPE_WORDS.has(word));
  return distinctive.length > 0 ? distinctive : all;
}

/** First meaningful word of each place name ("Jerez de la Frontera" -> "jerez"). */
export function locationTokens(hints: string[]) {
  return [
    ...new Set(
      hints
        .map((hint) => words(hint).find((word) => word.length >= 4 && !STOP_WORDS.has(word)))
        .filter((word): word is string => Boolean(word)),
    ),
  ];
}

export function pageMatchesBusiness(html: string, business: { name: string; phone: string | null; locationHints: string[] }) {
  const raw = html.slice(0, 400_000);
  const text = ` ${normalizeText(raw.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))} `;
  const tokens = nameTokens(business.name);
  if (tokens.length === 0 || !tokens.every((token) => text.includes(` ${token} `))) return false;

  const phoneDigits = business.phone?.replace(/\D/g, "").slice(-9);
  if (phoneDigits && phoneDigits.length === 9 && raw.replace(/\D/g, "").includes(phoneDigits)) return true;
  return locationTokens(business.locationHints).some((token) => text.includes(` ${token} `));
}
