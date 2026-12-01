import { describe, expect, it } from "vitest";

import { SECTOR_BY_ID } from "@/lib/domain/sectors";
import { computeScore } from "@/lib/scoring/score";
import { DEFAULT_WEIGHTS } from "@/lib/scoring/weights";
import { recommendServices } from "@/lib/scoring/recommend";
import { mapOsmElement } from "@/lib/sources/osm-mapper";
import { analyzeWebsite } from "@/lib/sources/website-analysis";
import { buildCategoryFilter, radiusToBbox, withinArea, withinRadius } from "@/lib/sources/osm-pois";
import { domainKey, findDuplicate, nameKey, nameSimilarity, phoneKey } from "@/lib/search/dedupe";
import { evaluateCompany, mergeWebsiteAnalysis } from "@/lib/search/evaluate";

const NOW = "2026-11-27T12:00:00.000Z";
const hospitality = [SECTOR_BY_ID.hospitality];

describe("mapOsmElement", () => {
  it("maps tags without inventing data", () => {
    const draft = mapOsmElement(
      {
        type: "node",
        id: 42,
        lat: 36.68,
        lon: -6.13,
        tags: {
          name: "Bar La Plaza",
          amenity: "bar",
          phone: "+34 956 11 22 33;+34 600 000 000",
          "addr:street": "Calle Larga",
          "addr:housenumber": "5",
          "addr:city": "Jerez de la Frontera",
          "contact:facebook": "https://facebook.com/barlaplaza",
        },
      },
      hospitality,
      NOW,
    )!;

    expect(draft.name).toBe("Bar La Plaza");
    expect(draft.sector).toBe("Bar");
    expect(draft.sectorId).toBe("hospitality");
    expect(draft.phone).toBe("+34 956 11 22 33");
    expect(draft.address).toBe("Calle Larga, 5");
    expect(draft.rating).toBeNull();
    expect(draft.review_count).toBeNull();
    expect(draft.website).toBeNull();
    expect(draft.unverified_fields).toEqual(["phone"]);
    const noWebsite = draft.signals.find((signal) => signal.code === "no_website");
    expect(noWebsite?.kind).toBe("inference");
  });

  it("moves social URLs out of the website field and flags inactive businesses", () => {
    const draft = mapOsmElement(
      {
        type: "way",
        id: 7,
        center: { lat: 36.5, lon: -6.2 },
        tags: { name: "Café X", amenity: "cafe", website: "https://www.instagram.com/cafex", "disused:amenity": "cafe" },
      },
      hospitality,
      NOW,
    )!;
    expect(draft.website).toBeNull();
    expect(draft.socials).toContain("https://www.instagram.com/cafex");
    expect(draft.possibly_inactive).toBe(true);
    expect(draft.lat).toBe(36.5);
  });

  it("ignores unnamed elements", () => {
    expect(mapOsmElement({ type: "node", id: 1, tags: { amenity: "bar" } }, hospitality, NOW)).toBeNull();
  });
});

describe("analyzeWebsite", () => {
  const oldSite = `<html><head><title>X</title><script src="/js/jquery-1.7.2.min.js"></script></head>
    <body>Contacto: <a href="mailto:info@cafex.es">info@cafex.es</a> <a href="tel:+34956112233">Llámanos</a>
    © 2016 Café X</body></html>`;

  it("detects facts and inferences on an old website", () => {
    const analysis = analyzeWebsite(
      { ok: true, finalUrl: "http://cafex.es/", status: 200, html: oldSite, lastModified: null },
      ["bookings"],
      new Date(NOW),
    );
    const codes = analysis.signals.map((signal) => `${signal.code}:${signal.kind}`);
    expect(codes).toContain("no_https:fact");
    expect(codes).toContain("mobile_issues:fact");
    expect(codes).toContain("outdated_website:inference");
    expect(codes).toContain("process_improvement:inference");
    expect(analysis.emails).toEqual(["info@cafex.es"]);
    expect(analysis.phones).toEqual(["+34956112233"]);
  });

  it("reports an unreachable site as a fact plus inferences", () => {
    const analysis = analyzeWebsite({ ok: false, reason: "unreachable", detail: "el dominio no existe" }, [], new Date(NOW));
    expect(analysis.reachable).toBe(false);
    expect(analysis.signals.find((signal) => signal.code === "website_unreachable")?.kind).toBe("fact");
    expect(analysis.signals.find((signal) => signal.code === "possibly_inactive")?.kind).toBe("inference");
  });

  it("adds nothing for blocked (private) URLs", () => {
    const analysis = analyzeWebsite({ ok: false, reason: "blocked", detail: "dirección privada" }, [], new Date(NOW));
    expect(analysis.signals).toHaveLength(0);
  });
});

describe("scoring", () => {
  it("lets companies without a website reach a high score", () => {
    const result = computeScore(
      [
        { code: "no_website", label: "", kind: "inference", evidence: "", source: "", strength: 1 },
        { code: "contact_available", label: "", kind: "fact", evidence: "", source: "", strength: 1 },
        { code: "app_need", label: "", kind: "inference", evidence: "", source: "", strength: 1 },
      ],
      false,
      DEFAULT_WEIGHTS,
    );
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.factors[0].code).toBe("no_website");
    expect(result.factors.reduce((sum, factor) => sum + factor.points, 0)).toBeCloseTo(result.score, 0);
  });

  it("ignores website-quality factors for companies without a website", () => {
    const result = computeScore(
      [{ code: "no_https", label: "", kind: "fact", evidence: "", source: "", strength: 1 }],
      false,
      DEFAULT_WEIGHTS,
    );
    expect(result.score).toBe(0);
  });

  it("respects custom weights", () => {
    const signals = [{ code: "no_website" as const, label: "", kind: "inference" as const, evidence: "", source: "", strength: 1 }];
    const low = computeScore(signals, false, { ...DEFAULT_WEIGHTS, no_website: 5 });
    const high = computeScore(signals, false, { ...DEFAULT_WEIGHTS, no_website: 80 });
    expect(high.score).toBeGreaterThan(low.score);
  });
});

describe("recommendServices", () => {
  it("only recommends services the user offers", () => {
    const signals = [
      { code: "no_website" as const, label: "Sin web", kind: "inference" as const, evidence: "", source: "", strength: 1 },
    ];
    expect(recommendServices(signals, ["web_development"]).services).toEqual(["web_development"]);
    const none = recommendServices(signals, ["maintenance"]);
    expect(none.services).toEqual([]);
    expect(none.reason).toMatch(/no encajan/);
  });
});

describe("dedupe", () => {
  it("normalizes keys like the SQL trigger", () => {
    expect(nameKey("Café  Ñandú")).toBe("cafe nandu");
    expect(phoneKey("+34 956 12 34 56")).toBe("956123456");
    expect(domainKey("https://www.cafe.es/contacto")).toBe("cafe.es");
  });

  it("merges only clear matches and flags doubtful ones", () => {
    const existing = [
      { id: "a", name: "Bar La Plaza", phone_key: "956112233", domain_key: null, city: "Jerez", lat: 36.68, lng: -6.13 },
    ];
    expect(
      findDuplicate({ name: "Bar la Plaza Jerez", phone: "956 11 22 33", website: null, city: "Jerez", lat: null, lng: null }, existing).kind,
    ).toBe("certain");
    expect(
      findDuplicate({ name: "Bar La Plaza", phone: null, website: null, city: "Jerez", lat: 36.6801, lng: -6.1301 }, existing).kind,
    ).toBe("doubtful");
    expect(
      findDuplicate({ name: "Zapatería Pepe", phone: null, website: null, city: "Jerez", lat: 36.6801, lng: -6.1301 }, existing).kind,
    ).toBe("none");
    expect(nameSimilarity("abc", "abc")).toBe(1);
  });
});

describe("evaluate + merge", () => {
  it("verifies OSM contact data found on the official website", () => {
    const company = {
      website: "http://cafex.es",
      phone: "956 11 22 33",
      email: null,
      socials: [],
      signals: [],
      unverified_fields: ["phone", "website"],
    };
    const analysis = analyzeWebsite(
      {
        ok: true,
        finalUrl: "https://cafex.es/",
        status: 200,
        html: '<meta name="viewport" content="width=device-width"><a href="tel:+34956112233">x</a><a href="mailto:hola@cafex.es">m</a>',
        lastModified: null,
      },
      [],
      new Date(NOW),
    );
    const merged = mergeWebsiteAnalysis(company, analysis);
    expect(merged.unverified_fields).toEqual([]);
    expect(merged.email).toBe("hola@cafex.es");
    const evaluation = evaluateCompany(merged, DEFAULT_WEIGHTS, ["web_development"]);
    expect(evaluation.confidence).toBe("high");
    expect(evaluation.verified).toBe(true);
  });
});

describe("local OSM queries", () => {
  it("builds the category filter for PostgREST", () => {
    expect(buildCategoryFilter(SECTOR_BY_ID.hospitality.filters)).toBe("amenity.in.(restaurant,cafe,bar,pub,fast_food,ice_cream)");
    expect(buildCategoryFilter([{ key: "shop" }, { key: "craft", values: ["winery"] }, { key: "unknown" }])).toBe(
      "shop.not.is.null,craft.in.(winery)",
    );
    expect(buildCategoryFilter([{ key: "shop", values: ["wine);drop"] }])).toBe("shop.in.(winedrop)");
  });

  it("trims a radius search to the circle", () => {
    const [south, north, west, east] = radiusToBbox(36.68, -6.13, 15);
    expect(south).toBeCloseTo(36.5452, 3);
    expect(north).toBeCloseTo(36.8147, 3);
    expect(west).toBeCloseTo(-6.298, 3);
    expect(east).toBeCloseTo(-5.9619, 3);
    expect(withinRadius({ lat: 36.68, lng: -6.13, radiusKm: 15 }, 36.7, -6.1)).toBe(true);
    // Inside the bounding box but in its corner, outside the circle
    expect(withinArea({ kind: "radius", lat: 36.68, lng: -6.13, radiusKm: 15 }, 36.81, -5.97)).toBe(false);
  });

  it("keeps only the points inside a municipality outline, honoring holes", () => {
    const polygon = {
      type: "Polygon" as const,
      coordinates: [
        [[-6.3, 36.5], [-6.0, 36.5], [-6.0, 36.8], [-6.3, 36.8], [-6.3, 36.5]],
        [[-6.2, 36.6], [-6.1, 36.6], [-6.1, 36.7], [-6.2, 36.7], [-6.2, 36.6]],
      ],
    };
    const area = { kind: "polygon" as const, bbox: [36.5, 36.8, -6.3, -6.0] as [number, number, number, number], polygon };
    expect(withinArea(area, 36.55, -6.25)).toBe(true);
    expect(withinArea(area, 36.65, -6.15)).toBe(false);
    expect(withinArea(area, 36.9, -6.15)).toBe(false);
  });
});

describe("proposals", async () => {
  const { buildProposal, mailtoHref } = await import("@/lib/proposals/template");
  it("words inferences as impressions and includes every section", () => {
    const { subject, body } = buildProposal({
      companyName: "Café X",
      sector: "Cafetería",
      city: "Jerez",
      service: "ui_ux_redesign",
      signals: [
        { code: "no_https", label: "Sin HTTPS", kind: "fact", evidence: "", source: "", strength: 1 },
        { code: "outdated_website", label: "Web desactualizada", kind: "inference", evidence: "", source: "", strength: 0.6 },
      ],
    });
    expect(subject).toContain("Café X");
    expect(body).toContain("he comprobado que su web no usa conexión segura (HTTPS)");
    expect(body).toContain("me ha parecido que su web lleva tiempo sin actualizarse");
    expect(body).toContain("Lo que ganarían");
    expect(body).toContain("Idea inicial");
    expect(body).toMatch(/hablamos 15 minutos/);
  });
  it("builds a mailto link without '+' for spaces", () => {
    expect(mailtoHref("a@b.es", "Hola equipo", "x y")).toBe("mailto:a%40b.es?subject=Hola%20equipo&body=x%20y");
  });
});

describe("csv export", async () => {
  const { toCsv } = await import("@/lib/export/records");
  it("escapes separators and neutralizes formulas", () => {
    const record = Object.fromEntries(
      ["name", "sector", "address", "city", "province", "lat", "lng", "phone", "email", "website", "socials", "score", "confidence", "facts", "inferences", "services", "stage", "saved", "verified", "unverified", "source", "checkedAt"].map((key) => [key, null]),
    ) as never as Parameters<typeof toCsv>[0][number];
    const csv = toCsv([{ ...record, name: 'Bar "La; Plaza"', phone: "=HYPERLINK(1)" }]);
    expect(csv.startsWith("﻿Nombre;")).toBe(true);
    expect(csv).toContain('"Bar ""La; Plaza"""');
    expect(csv).toContain("'=HYPERLINK(1)");
  });
});

describe("website discovery matching", async () => {
  const { domainCandidates, pageMatchesBusiness } = await import("@/lib/sources/website-matching");

  it("builds domains from the business name", () => {
    expect(domainCandidates("Tabanco El Pasaje")).toEqual([
      "tabancoelpasaje.es",
      "tabancoelpasaje.com",
      "elpasaje.es",
      "elpasaje.com",
      "pasaje.es",
      "pasaje.com",
    ]);
    expect(domainCandidates("Café Bar Wimpy")).toContain("cafebarwimpy.es");
    expect(domainCandidates("Bar")).toEqual([]);
  });

  const business = { name: "Tabanco El Pasaje", phone: "+34 956 33 33 59", locationHints: ["Jerez de la Frontera"] };

  it("accepts a homepage with the name and the town", () => {
    expect(pageMatchesBusiness("<title>Tabanco El Pasaje</title><p>Calle Santa María, Jerez</p>", business)).toBe(true);
  });

  it("accepts a homepage with the name and the phone", () => {
    expect(pageMatchesBusiness("<h1>El Pasaje</h1><a href='tel:956333359'>Llámanos</a>", business)).toBe(true);
  });

  it("rejects parked domains and namesakes elsewhere", () => {
    expect(pageMatchesBusiness("<title>pasaje.es is for sale</title>", business)).toBe(false);
    expect(pageMatchesBusiness("<title>Restaurante El Pasaje</title><p>Madrid</p>", business)).toBe(false);
  });
});
