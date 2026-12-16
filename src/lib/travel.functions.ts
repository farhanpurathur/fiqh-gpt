import { createServerFn } from "@tanstack/react-start";

export type TravelPoint = {
  label: string;
  placeId?: string | null;
  lat?: number | null;
  lng?: number | null;
};

export type TripResult = {
  origin: TravelPoint;
  destination: TravelPoint;
  distanceKm: number;
  distanceMiles: number;
  durationMinutes: number | null;
  mode: "driving" | "straight-line";
};

/** Words that mean the question is about travelling, so the trip card should open. */
const TRAVEL_WORDS = [
  "travel",
  "travelling",
  "traveling",
  "traveller",
  "traveler",
  "journey",
  "trip",
  "safar",
  "musafir",
  "musaafir",
  "qasr",
  "qasar",
  "shorten",
  "shortening",
  "combine prayer",
  "combining prayer",
  "jam'",
  "on the road",
  "road trip",
  "flight",
  "flying",
  "airport",
  "pilgrimage",
  "umrah",
  "hajj journey",
  "distance",
  "kilometre",
  "kilometer",
  "miles away",
  "سفر",
  "مسافر",
  "قصر",
];

export function isTravelQuestion(text: string): boolean {
  const lower = text.toLowerCase();
  return TRAVEL_WORDS.some((word) => lower.includes(word));
}

function point(input: TravelPoint): TravelPoint {
  return {
    label: String(input.label ?? "").slice(0, 200),
    placeId: input.placeId ?? null,
    lat: typeof input.lat === "number" ? input.lat : null,
    lng: typeof input.lng === "number" ? input.lng : null,
  };
}

/** Place suggestions for the departure / arrival boxes. */
export const searchPlaces = createServerFn({ method: "POST" })
  .inputValidator((input: { query: string; sessionToken: string }) => ({
    query: String(input?.query ?? "").slice(0, 120),
    sessionToken: String(input?.sessionToken ?? "").slice(0, 60),
  }))
  .handler(async ({ data }) => {
    const { suggestPlaces } = await import("./travel.server");
    return suggestPlaces(data.query, data.sessionToken);
  });

/** Driving distance between the two chosen places. */
export const computeTrip = createServerFn({ method: "POST" })
  .inputValidator((input: { origin: TravelPoint; destination: TravelPoint }) => ({
    origin: point(input.origin),
    destination: point(input.destination),
  }))
  .handler(async ({ data }): Promise<TripResult> => {
    const { computeDistance } = await import("./travel.server");
    return computeDistance(data.origin, data.destination);
  });

/** Turns the device's coordinates into a readable place name. */
export const locateMe = createServerFn({ method: "POST" })
  .inputValidator((input: { lat: number; lng: number }) => ({
    lat: Number(input?.lat),
    lng: Number(input?.lng),
  }))
  .handler(async ({ data }): Promise<TravelPoint> => {
    const { describeCoords } = await import("./travel.server");
    if (!Number.isFinite(data.lat) || !Number.isFinite(data.lng)) {
      throw new Error("That location could not be read.");
    }
    return describeCoords(data.lat, data.lng);
  });

/** Reads the start and end out of a shared Google Maps route link. */
export const readMapsLink = createServerFn({ method: "POST" })
  .inputValidator((input: { url: string }) => ({ url: String(input?.url ?? "").slice(0, 600) }))
  .handler(async ({ data }) => {
    const { parseMapsLink } = await import("./travel.server");
    if (!/google\.[a-z.]+\/maps|goo\.gl/i.test(data.url)) {
      throw new Error("That does not look like a Google Maps link.");
    }
    return parseMapsLink(data.url);
  });

/** The sentence appended to the question so the answer uses the real distance. */
export function tripNote(trip: TripResult): string {
  const duration =
    trip.durationMinutes !== null
      ? `, about ${Math.floor(trip.durationMinutes / 60)}h ${trip.durationMinutes % 60}m by road`
      : "";
  const kind = trip.mode === "driving" ? "road distance" : "straight-line distance";
  return `\n\n[Trip details — departure: ${trip.origin.label}; arrival: ${trip.destination.label}; ${kind} ${trip.distanceKm} km (${trip.distanceMiles} miles)${duration}. Please judge the safar ruling against this distance.]`;
}
