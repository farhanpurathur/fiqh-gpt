/** Free map & routing helpers (server only) using OpenStreetMap (Photon + Nominatim) and OSRM. */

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

const USER_AGENT = "FiqhGPT/1.0 (https://fiqhgpt.app)";
const EARTH_KM = 6371;

function parseOsmPlaceId(placeId: string | null | undefined): { lat: number; lng: number } | null {
  if (!placeId) return null;
  const match = /^osm:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(placeId.trim());
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function makePlaceId(lat: number, lng: number): string {
  return `osm:${lat.toFixed(6)},${lng.toFixed(6)}`;
}

async function photonSearch(query: string, limit: number): Promise<TravelPoint[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=${limit}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        name?: string;
        city?: string;
        town?: string;
        village?: string;
        state?: string;
        country?: string;
      };
    }>;
  };

  const out: TravelPoint[] = [];
  for (const f of data.features ?? []) {
    const coords = f.geometry?.coordinates;
    if (!coords || coords.length < 2) continue;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const p = f.properties ?? {};
    const parts = [p.name, p.city ?? p.town ?? p.village, p.state, p.country].filter(Boolean);
    const deduped = parts.filter((v, i) => parts.indexOf(v) === i);
    const label = deduped.join(", ") || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    out.push({ label, placeId: makePlaceId(lat, lng), lat, lng });
  }
  return out;
}

async function nominatimSearch(query: string, limit: number): Promise<TravelPoint[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=${limit}&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as Array<{
    display_name?: string;
    lat?: string;
    lon?: string;
  }>;
  const out: TravelPoint[] = [];
  for (const item of data ?? []) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const label = item.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    out.push({ label, placeId: makePlaceId(lat, lng), lat, lng });
  }
  return out;
}

/** Place suggestions for the departure / arrival search boxes (free OSM search). */
export async function suggestPlaces(
  input: string,
  _sessionToken: string,
): Promise<{ placeId: string; label: string }[]> {
  const query = input.trim().slice(0, 120);
  if (query.length < 3) return [];

  let points: TravelPoint[] = [];
  try {
    points = await photonSearch(query, 6);
  } catch (err) {
    console.error("Photon place search failed:", err);
  }
  if (points.length === 0) {
    try {
      points = await nominatimSearch(query, 6);
    } catch (err) {
      console.error("Nominatim place search failed:", err);
    }
  }
  return points
    .filter((p): p is TravelPoint & { placeId: string } => Boolean(p.placeId))
    .slice(0, 6)
    .map((p) => ({ placeId: p.placeId, label: p.label }));
}

/** Free-text lookup, used for names pulled out of a pasted Maps link or manual input. */
export async function findPlace(text: string): Promise<TravelPoint | null> {
  const query = text.trim().slice(0, 200);
  if (!query) return null;

  try {
    const photon = await photonSearch(query, 1);
    if (photon[0]) return photon[0];
  } catch (err) {
    console.error("Photon lookup failed:", err);
  }
  try {
    const nom = await nominatimSearch(query, 1);
    if (nom[0]) return nom[0];
  } catch (err) {
    console.error("Nominatim lookup failed:", err);
  }
  return null;
}

/** Reverse geocode a device location using free OpenStreetMap Nominatim. */
export async function describeCoords(lat: number, lng: number): Promise<TravelPoint> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data = (await res.json()) as { display_name?: string };
      if (data.display_name) {
        return { label: data.display_name, placeId: makePlaceId(lat, lng), lat, lng };
      }
    }
  } catch (error) {
    console.error("Reverse geocode failed", error);
  }
  return { label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, placeId: makePlaceId(lat, lng), lat, lng };
}

async function ensureCoords(point: TravelPoint): Promise<TravelPoint> {
  if (typeof point.lat === "number" && typeof point.lng === "number") return point;
  const fromId = parseOsmPlaceId(point.placeId);
  if (fromId) return { ...point, lat: fromId.lat, lng: fromId.lng };
  const found = await findPlace(point.label);
  if (found && typeof found.lat === "number" && typeof found.lng === "number") {
    return {
      ...point,
      lat: found.lat,
      lng: found.lng,
      placeId: found.placeId ?? point.placeId ?? null,
    };
  }
  return point;
}

function straightLineKm(a: TravelPoint, b: TravelPoint): number | null {
  if (
    typeof a.lat !== "number" ||
    typeof a.lng !== "number" ||
    typeof b.lat !== "number" ||
    typeof b.lng !== "number"
  ) {
    return null;
  }
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Driving distance using free OSRM routing, with a straight-line fallback. */
export async function computeDistance(
  rawOrigin: TravelPoint,
  rawDestination: TravelPoint,
): Promise<TripResult> {
  const [origin, destination] = await Promise.all([
    ensureCoords(rawOrigin),
    ensureCoords(rawDestination),
  ]);

  let distanceKm: number | null = null;
  let durationMinutes: number | null = null;
  let mode: TripResult["mode"] = "driving";

  if (
    typeof origin.lat === "number" &&
    typeof origin.lng === "number" &&
    typeof destination.lat === "number" &&
    typeof destination.lng === "number"
  ) {
    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=false`;
      const res = await fetch(osrmUrl, {
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          code?: string;
          routes?: Array<{ distance?: number; duration?: number }>;
        };
        const route = data.routes?.[0];
        if (route && typeof route.distance === "number" && route.distance > 0) {
          distanceKm = route.distance / 1000;
          durationMinutes =
            typeof route.duration === "number" && route.duration > 0
              ? Math.round(route.duration / 60)
              : null;
        }
      }
    } catch (error) {
      console.error("OSRM route computation failed", error);
    }
  }

  if (distanceKm === null) {
    const fallback = straightLineKm(origin, destination);
    if (fallback === null) {
      throw new Error(
        "No road route was found between those two places. Try picking them from the suggestions.",
      );
    }
    distanceKm = fallback;
    mode = "straight-line";
  }

  return {
    origin,
    destination,
    distanceKm: Math.round(distanceKm * 10) / 10,
    distanceMiles: Math.round(distanceKm * 0.621371 * 10) / 10,
    durationMinutes,
    mode,
  };
}

const COORD_RE = /^-?\d{1,3}(\.\d+)?,\s*-?\d{1,3}(\.\d+)?$/;

function pointFromToken(token: string): TravelPoint | null {
  const clean = decodeURIComponent(token.replace(/\+/g, " ")).trim();
  if (!clean || clean.startsWith("@") || clean.startsWith("!")) return null;
  if (/^data[=/]/i.test(clean) || clean.includes("!")) return null;
  if (COORD_RE.test(clean)) {
    const [lat, lng] = clean.split(",").map((v) => Number(v.trim()));
    return { label: clean, lat: lat!, lng: lng! };
  }
  return { label: clean };
}

/** True when a label is link plumbing rather than a place name. */
function isGarbageLabel(label: string | undefined | null): boolean {
  if (!label) return true;
  return label.includes("!") || /^data[=/]/i.test(label) || label.startsWith("@");
}

/** Reads a start and end out of a pasted or shared Google Maps link. */
export async function parseMapsLink(
  rawUrl: string,
): Promise<{ origin: TravelPoint | null; destination: TravelPoint | null }> {
  let url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;

  let finalUrl = url;
  if (/goo\.gl|maps\.app\.goo\.gl/i.test(url)) {
    try {
      const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(10000) });
      finalUrl = response.url || url;
    } catch (error) {
      console.error("Could not expand the short Maps link", error);
      throw new Error("That short Google Maps link could not be opened. Try the full link.");
    }
  }

  const dir = finalUrl.match(/\/maps\/dir\/([^?]*)/i);
  let origin: TravelPoint | null = null;
  let destination: TravelPoint | null = null;

  if (dir?.[1]) {
    const parts = dir[1]
      .split("/")
      .map((p) => pointFromToken(p))
      .filter((p): p is TravelPoint => Boolean(p));
    if (parts.length >= 2) {
      origin = parts[0]!;
      destination = parts[parts.length - 1]!;
    } else if (parts.length === 1) {
      destination = parts[0]!;
    }
  } else {
    const place = finalUrl.match(/\/maps\/place\/([^/?]+)/i);
    if (place?.[1]) destination = pointFromToken(place[1]);
    if (!destination) {
      const at = finalUrl.match(/@(-?\d+(\.\d+)?),(-?\d+(\.\d+)?)/);
      if (at) {
        destination = { label: `${at[1]}, ${at[3]}`, lat: Number(at[1]), lng: Number(at[3]) };
      }
    }
  }

  const coordPairs = [...finalUrl.matchAll(/!2m2!1d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/g)].map(
    (m) => ({ lng: Number(m[1]), lat: Number(m[2]) }),
  );
  if (coordPairs.length >= 1) {
    const first = coordPairs[0]!;
    const last = coordPairs[coordPairs.length - 1]!;
    if (coordPairs.length >= 2) {
      origin = {
        label: origin?.label ?? `${first.lat}, ${first.lng}`,
        lat: first.lat,
        lng: first.lng,
      };
      destination = {
        label: destination?.label ?? `${last.lat}, ${last.lng}`,
        lat: last.lat,
        lng: last.lng,
      };
    } else if (!destination || typeof destination.lat !== "number") {
      destination = {
        label: destination?.label ?? `${last.lat}, ${last.lng}`,
        lat: last.lat,
        lng: last.lng,
      };
    }
  }

  const resolve = async (point: TravelPoint | null) => {
    if (!point) return null;
    if (typeof point.lat === "number") {
      if (isGarbageLabel(point.label) || COORD_RE.test(point.label)) {
        return describeCoords(point.lat, point.lng as number);
      }
      return point;
    }
    return (await findPlace(point.label)) ?? point;
  };

  return { origin: await resolve(origin), destination: await resolve(destination) };
}
