import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { fetchPublicImage } from "./website-check";
import { nameTokens, normalizeText } from "./website-matching";

/**
 * Google Places API (New): photos of the business's Google Maps listing.
 * - Text Search: https://developers.google.com/maps/documentation/places/web-service/text-search
 * - Place Photos: https://developers.google.com/maps/documentation/places/web-service/place-photos
 * Google's terms forbid storing Places content except the place ID, so photos are fetched when
 * the preview is drawn and never saved. Author attributions must be shown with the photos.
 * Billing: requires a Google Cloud billing account; every call counts against GOOGLE_PLACES_DAILY_LIMIT.
 */
const API = "https://places.googleapis.com/v1";
const USAGE_SOURCE = "google_places";
const MAX_DISTANCE_M = 400;

export function googlePlacesConfig() {
  return {
    configured: Boolean(process.env.GOOGLE_PLACES_API_KEY),
    dailyLimit: Number(process.env.GOOGLE_PLACES_DAILY_LIMIT) || 150,
  };
}

/** Reserves `count` calls from today's budget; returns how many are allowed. */
async function reserve(count: number) {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await admin.from("source_usage").select("requests").eq("source", USAGE_SOURCE).eq("day", today).maybeSingle();
  const used = data?.requests ?? 0;
  const allowed = Math.max(0, Math.min(count, googlePlacesConfig().dailyLimit - used));
  if (allowed > 0) {
    await admin.from("source_usage").upsert({ source: USAGE_SOURCE, day: today, requests: used + allowed }, { onConflict: "source,day" });
  }
  return allowed;
}

function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export type PlaceCandidate = { id: string; name: string; lat: number | null; lng: number | null };

/** True when the Google result is the same business: shares the distinctive name words and is close by. */
export function placeMatches(
  business: { name: string; lat: number | null; lng: number | null },
  candidate: PlaceCandidate,
) {
  const tokens = nameTokens(business.name);
  const text = ` ${normalizeText(candidate.name)} `;
  if (!tokens.length || !tokens.every((token) => text.includes(` ${token} `))) return false;
  if (business.lat == null || business.lng == null || candidate.lat == null || candidate.lng == null) return true;
  return distanceMeters({ lat: business.lat, lng: business.lng }, { lat: candidate.lat, lng: candidate.lng }) <= MAX_DISTANCE_M;
}

type Business = { name: string; address: string | null; city: string | null; lat: number | null; lng: number | null };

/** Finds the Google place ID of the business, or null if there is no confident match. */
export async function findPlaceId(business: Business): Promise<string | null> {
  if (!googlePlacesConfig().configured || (await reserve(1)) === 0) return null;
  const body: Record<string, unknown> = {
    textQuery: [business.name, business.address, business.city].filter(Boolean).join(", "),
    languageCode: "es",
    regionCode: "ES",
    pageSize: 3,
  };
  if (business.lat != null && business.lng != null) {
    body.locationBias = { circle: { center: { latitude: business.lat, longitude: business.lng }, radius: 500 } };
  }
  try {
    const response = await fetch(`${API}/places:searchText`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": process.env.GOOGLE_PLACES_API_KEY!,
        "X-Goog-FieldMask": "places.id,places.displayName,places.location",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) {
      console.warn("[places] text search failed", response.status, (await response.text()).slice(0, 300));
      return null;
    }
    const data = (await response.json()) as {
      places?: Array<{ id?: string; displayName?: { text?: string }; location?: { latitude?: number; longitude?: number } }>;
    };
    const match = (data.places ?? [])
      .map((place) => ({
        id: place.id ?? "",
        name: place.displayName?.text ?? "",
        lat: place.location?.latitude ?? null,
        lng: place.location?.longitude ?? null,
      }))
      .find((candidate) => candidate.id && placeMatches(business, candidate));
    return match?.id ?? null;
  } catch {
    return null;
  }
}

export type PlacePhoto = { mimeType: string; bytes: Uint8Array; author: string | null };

type PhotoRef = { name?: string; authorAttributions?: Array<{ displayName?: string }> };

/** Photo references of the place (one Place Details call). */
export async function placePhotoRefs(placeId: string): Promise<PhotoRef[]> {
  if (!googlePlacesConfig().configured || (await reserve(1)) === 0) return [];
  try {
    const response = await fetch(`${API}/places/${encodeURIComponent(placeId)}`, {
      headers: { "X-Goog-Api-Key": process.env.GOOGLE_PLACES_API_KEY!, "X-Goog-FieldMask": "photos" },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) {
      console.warn("[places] details failed", response.status);
      return [];
    }
    return (((await response.json()) as { photos?: PhotoRef[] }).photos ?? []).filter((photo) => photo.name);
  } catch {
    return [];
  }
}

/** Downloads up to `max` photos of the place (not stored anywhere). */
export async function placePhotos(placeId: string, max = 4): Promise<PlacePhoto[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY!;
  const wanted = (await placePhotoRefs(placeId)).slice(0, max);
  const allowed = await reserve(wanted.length);
  const results = await Promise.all(
    wanted.slice(0, allowed).map(async (photo) => {
      try {
        const response = await fetch(
          `${API}/${photo.name}/media?maxWidthPx=1200&skipHttpRedirect=true&key=${encodeURIComponent(key)}`,
          { signal: AbortSignal.timeout(10_000), cache: "no-store" },
        );
        if (!response.ok) return null;
        const { photoUri } = (await response.json()) as { photoUri?: string };
        if (!photoUri) return null;
        const image = await fetchPublicImage(photoUri, 4_000_000);
        if (!image.ok) return null;
        return { mimeType: image.mimeType, bytes: image.bytes, author: photo.authorAttributions?.[0]?.displayName ?? null };
      } catch {
        return null;
      }
    }),
  );
  return results.filter((photo): photo is PlacePhoto => Boolean(photo));
}
