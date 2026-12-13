import assert from "node:assert/strict"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import {
  LocationError,
  classifyGeolocationError,
  coarseLocationFromZip,
  coarsenLocation,
  getCoarseLocation,
  locationErrorMessage,
  parseZip,
  resolveCoarseLocation,
} from "../lib/location"
import { HeroHelpRequest } from "../components/hero/hero-help-request"
import { PracticalHelpOfferPanel } from "../components/hero/practical-help-offer-panel"
import { ResourceWatchPanel } from "../components/resources/resource-watch-panel"

const ROOT = join(import.meta.dirname, "..")
const read = (path: string) => readFileSync(join(ROOT, path), "utf8")

type GeoStub = {
  getCurrentPosition: (
    ok: (position: { coords: { latitude: number; longitude: number } }) => void,
    err: (error: { code: number }) => void,
    options?: PositionOptions,
  ) => void
}
const geoOk = (latitude: number, longitude: number): GeoStub => ({
  getCurrentPosition: (ok) => ok({ coords: { latitude, longitude } }),
})
const geoErr = (code: number): GeoStub => ({
  getCurrentPosition: (_ok, err) => err({ code }),
})

test("coarsening rounds to about 1 km and rejects impossible coordinates", () => {
  assert.deepEqual(coarsenLocation(42.123456, -75.987654), { lat: 42.12, lon: -75.99 })
  assert.deepEqual(coarsenLocation(-33.865143, 151.2099), { lat: -33.87, lon: 151.21 })
  assert.equal(coarsenLocation(91, 0), null)
  assert.equal(coarsenLocation(0, 181), null)
  assert.equal(coarsenLocation(Number.NaN, 0), null)
})

test("getCoarseLocation only ever returns the coarsened value", async () => {
  const coarse = await getCoarseLocation({ geolocation: geoOk(42.123456, -75.987654) as never })
  assert.deepEqual(coarse, { lat: 42.12, lon: -75.99 })
  for (const value of Object.values(coarse)) assert.ok(!/\.\d{3,}/.test(String(value)))
})

test("denied, timeout, unavailable and unsupported are distinct, with iOS Settings guidance for denied", async () => {
  assert.equal(classifyGeolocationError(1), "denied")
  assert.equal(classifyGeolocationError(2), "unavailable")
  assert.equal(classifyGeolocationError(3), "timeout")
  const kinds = new Set<string>()
  for (const [code, kind] of [[1, "denied"], [2, "unavailable"], [3, "timeout"]] as const) {
    await assert.rejects(
      getCoarseLocation({ geolocation: geoErr(code) as never }),
      (error: unknown) => error instanceof LocationError && error.kind === kind,
    )
    kinds.add(locationErrorMessage(kind))
  }
  assert.equal(kinds.size, 3, "each failure gets its own plain-language message")
  assert.match(locationErrorMessage("denied"), /Settings > Privacy & Security > Location Services/)
  assert.match(locationErrorMessage("denied"), /ZIP code/)
  assert.match(locationErrorMessage("timeout"), /timed out/)
  await assert.rejects(
    getCoarseLocation({ geolocation: null }),
    (error: unknown) => error instanceof LocationError && error.kind === "unsupported",
  )
})

test("ZIP fallback validates, drops the +4, and sends only the 5-digit ZIP", async () => {
  assert.equal(parseZip("13901"), "13901")
  assert.equal(parseZip(" 13901-1234 "), "13901")
  for (const bad of ["", "1390", "139011", "abcde", "13901-123"]) assert.equal(parseZip(bad), null, bad)

  let requested = ""
  const fetchImpl = async (url: string) => {
    requested = url
    return { ok: true, json: async () => [{ lat: "42.098765", lon: "-75.912345" }] }
  }
  const coarse = await coarseLocationFromZip("13901-1234", fetchImpl)
  assert.deepEqual(coarse, { lat: 42.1, lon: -75.91 })
  assert.match(requested, /postalcode=13901(&|$)/)
  assert.ok(!requested.includes("1234"), "the +4 never leaves the device")

  let fetched = false
  await assert.rejects(
    coarseLocationFromZip("nope", async () => { fetched = true; return { ok: true, json: async () => [] } }),
    (error: unknown) => error instanceof LocationError && error.kind === "invalid-zip",
  )
  assert.equal(fetched, false, "an invalid ZIP is never sent anywhere")
  await assert.rejects(
    coarseLocationFromZip("00000", async () => ({ ok: true, json: async () => [] })),
    (error: unknown) => error instanceof LocationError && error.kind === "unavailable",
  )
})

test("resolveCoarseLocation prefers a typed ZIP and otherwise uses coarse device location", async () => {
  const fromZip = await resolveCoarseLocation({
    zip: "13901",
    geolocation: geoErr(1) as never,
    fetchImpl: async () => ({ ok: true, json: async () => [{ lat: "42.098765", lon: "-75.912345" }] }),
  })
  assert.deepEqual(fromZip, { lat: 42.1, lon: -75.91 })
  const fromDevice = await resolveCoarseLocation({ zip: "  ", geolocation: geoOk(42.123456, -75.987654) as never })
  assert.deepEqual(fromDevice, { lat: 42.12, lon: -75.99 })
})

// --- Source-scan guard -------------------------------------------------------
// Precise coordinates may only be touched in the allowlisted exact-share
// exceptions (plus the coarse utility itself and directions to a public
// listing). Any new raw-coordinate use elsewhere fails this test, so a future
// panel cannot quietly start POSTing precise lat/lon again.
const EXACT_SHARE_ALLOWLIST = new Map<string, string>([
  ["lib/location.ts", "the coarse-only utility itself; coarsens before returning"],
  ["components/emergency/emergency-modal.tsx", "explicit 'Share my exact location'"],
  ["lib/hooks/use-contact-alert.ts", "explicit 'Include my exact location' contact alert"],
  ["components/hero/hero-help-request.tsx", "explicit exact-location opt-in for the accepted Hero"],
  ["lib/contact-alerts.ts", "server builds the exact map link for the contact text"],
  ["lib/safer-use.ts", "directions to a public listing's coordinates, never the person's"],
])

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((entry) => {
    const rel = `${dir}/${entry}`
    if (statSync(join(ROOT, rel)).isDirectory()) return sourceFiles(rel)
    return /\.tsx?$/.test(entry) ? [rel] : []
  })
}

test("guard: no precise coordinates outside the labeled exact-share allowlist", () => {
  const violations: string[] = []
  for (const file of [...sourceFiles("app"), ...sourceFiles("components"), ...sourceFiles("lib")]) {
    if (EXACT_SHARE_ALLOWLIST.has(file)) continue
    read(file).split("\n").forEach((line, index) => {
      const at = `${file}:${index + 1}`
      // Raw device coordinates are fine only when coarsened on the same line.
      if (/\.coords\.(latitude|longitude)/.test(line) && !/coarsen\(|toFixed\(2\)/.test(line)) {
        violations.push(`${at} raw coords: ${line.trim()}`)
      }
      if (/getCurrentPosition|watchPosition/.test(line)) {
        violations.push(`${at} direct geolocation outside lib/location.ts: ${line.trim()}`)
      }
      if (/\.toFixed\([5-9]\)/.test(line)) {
        violations.push(`${at} high-precision formatting: ${line.trim()}`)
      }
    })
  }
  assert.deepEqual(violations, [])
})

test("the five formerly-leaking panels and the hero map use the coarse utility with a ZIP fallback", () => {
  const panels = [
    "components/hero/hero-availability-panel.tsx",
    "components/hero/practical-help-offer-panel.tsx",
    "components/resources/resource-watch-panel.tsx",
    "components/resources/predicted-resource-watch-panel.tsx",
    "components/hero/hero-help-request.tsx",
    "components/hero/hero-map.tsx",
  ]
  for (const panel of panels) {
    const source = read(panel)
    assert.match(source, /from "@\/lib\/location"/, panel)
    assert.match(source, /resolveCoarseLocation/, panel)
    assert.match(source, /ZipFallbackInput/, `${panel} offers the manual ZIP fallback`)
    assert.doesNotMatch(source, /const locationOnce/, `${panel} has no duplicated locationOnce copy`)
  }
  // Hero help request: precise read is gated on the explicit opt-in.
  assert.match(read("components/hero/hero-help-request.tsx"), /shareExact \? await exactLocationOnce\(\) : await resolveCoarseLocation/)
})

test("dead precise-location db helpers are gone", () => {
  const db = read("lib/db.ts")
  assert.doesNotMatch(db, /updateUserLocation|createEmergency\(|INSERT INTO locations|INSERT INTO emergencies/)
})

test("exact-share flows say 'exact location' plainly before sharing", () => {
  assert.match(read("components/emergency/emergency-modal.tsx"), /Share my exact location/)
  assert.match(read("components/emergency/emergency-modal.tsx"), /Include my exact location \(map link\)/)
  assert.match(read("components/contacts/emergency-contacts.tsx"), /Include my exact location as a map link/)
  assert.match(read("components/hero/hero-help-request.tsx"), /Share my exact location only with the Hero who accepts/)
  assert.match(read("components/hero/hero-availability-panel.tsx"), /Open requester-shared exact location/)
})

test("hero panels still render their opt-in flows after the location migration", () => {
  const help = renderToStaticMarkup(React.createElement(HeroHelpRequest))
  assert.match(help, /Ask a nearby Hero/)
  assert.match(help, /Share my exact location only with the Hero who accepts/)
  assert.match(help, /ZIP code/)
  const offer = renderToStaticMarkup(React.createElement(PracticalHelpOfferPanel))
  assert.match(offer, /Offer practical help nearby/)
  const watch = renderToStaticMarkup(React.createElement(ResourceWatchPanel))
  assert.match(watch, /Notify me when help appears nearby/)
  assert.match(watch, /ZIP code/)
})
