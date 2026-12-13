// Coarse-only location for anything that leaves the device.
//
// Privacy rule: precise coordinates never cross the network boundary from here.
// The browser may hand us an exact position, but this module rounds it to
// 2 decimal places (about 1 km) on-device and only ever returns the rounded
// value. The one deliberate exception in the app — a person explicitly opting
// to share their EXACT location (emergency share, contact alert, accepted-Hero
// handoff) — does not live in this module; those flows are labeled "exact
// location" in the UI and allowlisted in tests/feature-location-privacy.test.ts.

export interface CoarseLocation {
  lat: number
  lon: number
}

export type LocationErrorKind = "denied" | "timeout" | "unavailable" | "unsupported" | "invalid-zip"

export class LocationError extends Error {
  readonly kind: LocationErrorKind
  constructor(kind: LocationErrorKind, message?: string) {
    super(message ?? locationErrorMessage(kind))
    this.name = "LocationError"
    this.kind = kind
  }
}

/** Plain-language message per failure, so denied / timeout / unavailable are never conflated. */
export function locationErrorMessage(kind: LocationErrorKind): string {
  switch (kind) {
    case "denied":
      return "Location permission was denied, so NarcoGuard cannot find your approximate area automatically. " +
        "You can enter a ZIP code instead. To allow location: on iPhone/iPad open Settings > Privacy & Security > " +
        "Location Services, make sure it is on, then set Safari Websites (or this app) to “While Using”; " +
        "on Android check the browser's site settings for Location."
    case "timeout":
      return "Finding your location timed out. Try again, move where the signal is better, or enter a ZIP code instead."
    case "unavailable":
      return "Your location is unavailable right now. Try again in a moment, or enter a ZIP code instead."
    case "unsupported":
      return "This browser cannot share a location. Enter a ZIP code instead."
    case "invalid-zip":
      return "Enter a five-digit US ZIP code, or leave it blank to use your device location."
  }
}

/** GeolocationPositionError codes: 1 denied, 2 unavailable, 3 timeout. */
export function classifyGeolocationError(code: number | undefined): LocationErrorKind {
  if (code === 1) return "denied"
  if (code === 3) return "timeout"
  return "unavailable"
}

/** Round one coordinate to 2 decimal places (about 1 km). */
export function coarsenCoordinate(value: number): number {
  return Math.round(value * 100) / 100
}

/** Coarsen a lat/lon pair on-device; null when the input is not a real place on Earth. */
export function coarsenLocation(lat: number, lon: number): CoarseLocation | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat: coarsenCoordinate(lat), lon: coarsenCoordinate(lon) }
}

type GeolocationLike = Pick<Geolocation, "getCurrentPosition">

export interface CoarseLocationOptions {
  /** Injectable for tests; defaults to navigator.geolocation. */
  geolocation?: GeolocationLike | null
  timeoutMs?: number
  maximumAgeMs?: number
}

/**
 * One-shot device location, coarsened on-device before it is returned.
 * Callers only ever receive the ~1 km value, so nothing precise can be
 * put in a request body, URL, or log by accident.
 */
export function getCoarseLocation(options: CoarseLocationOptions = {}): Promise<CoarseLocation> {
  const geolocation = options.geolocation !== undefined
    ? options.geolocation
    : typeof navigator !== "undefined" && "geolocation" in navigator
      ? navigator.geolocation
      : null
  if (!geolocation) return Promise.reject(new LocationError("unsupported"))
  return new Promise<CoarseLocation>((resolve, reject) => {
    geolocation.getCurrentPosition(
      (position) => {
        const coarse = coarsenLocation(position.coords.latitude, position.coords.longitude)
        if (coarse) resolve(coarse)
        else reject(new LocationError("unavailable"))
      },
      (error) => reject(new LocationError(classifyGeolocationError(error?.code))),
      {
        enableHighAccuracy: false,
        timeout: options.timeoutMs ?? 10_000,
        maximumAge: options.maximumAgeMs ?? 120_000,
      },
    )
  })
}

/**
 * Validate a manual ZIP fallback. Accepts "13901" or "13901-1234" and keeps
 * only the 5-digit part — the +4 identifies a much smaller area and is dropped.
 */
export function parseZip(input: string): string | null {
  const match = /^\s*(\d{5})(?:-\d{4})?\s*$/.exec(input)
  return match ? match[1] : null
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "ok" | "json">>

/**
 * ZIP → approximate area. Only the 5-digit ZIP is sent (to OpenStreetMap's
 * Nominatim, the same lookup the resource finder already uses server-side);
 * the returned ZIP centre is coarsened before it comes back and nothing is stored.
 */
export async function coarseLocationFromZip(
  zipInput: string,
  fetchImpl: FetchLike = (url, init) => fetch(url, init),
): Promise<CoarseLocation> {
  const zip = parseZip(zipInput)
  if (!zip) throw new LocationError("invalid-zip")
  let body: unknown
  try {
    const params = new URLSearchParams({ postalcode: zip, countrycodes: "us", format: "json", limit: "1" })
    const response = await fetchImpl(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error("lookup failed")
    body = await response.json()
  } catch {
    throw new LocationError("unavailable", "That ZIP code could not be looked up right now. Check your connection, or use your device location instead.")
  }
  const first = Array.isArray(body) ? (body[0] as { lat?: string; lon?: string } | undefined) : undefined
  const coarse = first ? coarsenLocation(Number(first.lat), Number(first.lon)) : null
  if (!coarse) {
    throw new LocationError("unavailable", "That ZIP code could not be located. Check the digits, or use your device location instead.")
  }
  return coarse
}

/**
 * The one entry point panels use: a typed ZIP wins (no device permission
 * needed), otherwise one-shot device location. Either way the result is coarse.
 */
export async function resolveCoarseLocation(
  input: { zip?: string } & CoarseLocationOptions & { fetchImpl?: FetchLike } = {},
): Promise<CoarseLocation> {
  const zip = input.zip?.trim()
  if (zip) return coarseLocationFromZip(zip, input.fetchImpl)
  return getCoarseLocation(input)
}

/** Message safe to show the person for any failure from this module. */
export function locationFailureNote(error: unknown, fallback = "Your approximate location could not be read."): string {
  return error instanceof LocationError ? error.message : fallback
}
