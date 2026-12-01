/** Compact text summary of a homepage for the AI prompt. Pure, no network. */
export function pageDigest(html: string, maxChars = 3500) {
  const clean = (value: string) =>
    value
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
  const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const description = html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] ?? "";
  const headings = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((match) => clean(match[1]))
    .filter(Boolean)
    .slice(0, 15);
  const body = clean(
    (html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? html)
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " "),
  ).slice(0, maxChars);
  return { title, description: clean(description), headings, body };
}
