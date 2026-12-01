import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

import { placeMatches } from "@/lib/sources/google-places";

const business = { name: "Tabanco El Pasaje", lat: 36.6866, lng: -6.1372 };

describe("placeMatches", () => {
  it("accepts the same business nearby", () => {
    expect(placeMatches(business, { id: "1", name: "Tabanco El Pasaje", lat: 36.6868, lng: -6.1375 })).toBe(true);
  });
  it("rejects a different name", () => {
    expect(placeMatches(business, { id: "2", name: "Bar La Moderna", lat: 36.6866, lng: -6.1372 })).toBe(false);
  });
  it("rejects a namesake far away", () => {
    expect(placeMatches(business, { id: "3", name: "Tabanco El Pasaje", lat: 36.53, lng: -6.29 })).toBe(false);
  });
});
