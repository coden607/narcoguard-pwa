import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  BROOME_COUNTY_PACK,
  CURATED_CATEGORIES,
  CURATED_PACKS,
  curatedCategoriesPresent,
  curatedTelHref,
  curatedVerifiedLabel,
  filterCuratedResources,
  groupCuratedResources,
} from "../lib/curated-resources"

test("curated packs carry verified, contactable, non-duplicated listings", () => {
  assert.ok(CURATED_PACKS.length >= 1)
  for (const pack of CURATED_PACKS) {
    assert.match(pack.verifiedOn, /^\d{4}-\d{2}-\d{2}$/, `${pack.id} verifiedOn`)
    assert.ok(!Number.isNaN(Date.parse(pack.verifiedOn)), `${pack.id} verifiedOn parses`)
    assert.ok(pack.resources.length > 0, `${pack.id} has listings`)
    const names = new Set<string>()
    for (const resource of pack.resources) {
      assert.ok(resource.name.trim(), "name present")
      assert.ok(!names.has(resource.name), `duplicate listing: ${resource.name}`)
      names.add(resource.name)
      assert.ok((CURATED_CATEGORIES as readonly string[]).includes(resource.category), `${resource.name} category known`)
      assert.ok(resource.services.trim(), `${resource.name} describes its services`)
      assert.ok(resource.phone?.trim() || resource.website?.trim(), `${resource.name} has a phone or website`)
      if (resource.website) assert.match(resource.website, /^https:\/\//, `${resource.name} website is https`)
    }
  }
})

test("Broome County pack covers the core free-service categories and national hotlines", () => {
  const present = curatedCategoriesPresent(BROOME_COUNTY_PACK)
  for (const category of ["national-hotline", "housing", "food", "health", "benefits", "legal", "utilities", "employment"] as const) {
    assert.ok(present.includes(category), `Broome pack covers ${category}`)
  }
  const national = BROOME_COUNTY_PACK.resources.filter((resource) => resource.national)
  assert.ok(national.some((resource) => resource.phone?.includes("988")), "988 listed")
  assert.ok(national.some((resource) => resource.phone?.includes("911")), "911 listed")
})

test("housing-grant programs carry plain how-to-apply steps, not just a phone number", () => {
  const grantNames = [
    "Care Compass Collaborative — Social Care Network",
    "Truth Pharm — housing screening",
    "Greater Opportunities — Rapid Re-Housing",
    "Broome County DSS — emergency housing and Coordinated Entry",
    "HEAP — heating assistance (Broome County)",
    "Soldier On — SSVF veteran rapid rehousing",
  ]
  for (const name of grantNames) {
    const entry = BROOME_COUNTY_PACK.resources.find((resource) => resource.name === name)
    assert.ok(entry, `${name} listed`)
    assert.ok(entry.applySteps && entry.applySteps.length >= 3, `${name} has apply steps`)
    assert.ok(entry.eligibility, `${name} states eligibility`)
  }
  const component = readFileSync("components/resources/curated-directory.tsx", "utf8")
  assert.match(component, /How to apply/)
})

test("curated filtering matches category and every search word", () => {
  const housing = filterCuratedResources(BROOME_COUNTY_PACK, { category: "housing" })
  assert.ok(housing.length > 0)
  assert.ok(housing.every((resource) => resource.category === "housing"))

  const rent = filterCuratedResources(BROOME_COUNTY_PACK, { query: "rent" })
  assert.ok(rent.length > 0)
  assert.ok(rent.every((resource) => /rent/i.test(`${resource.name} ${resource.services} ${resource.eligibility ?? ""}`)))

  const none = filterCuratedResources(BROOME_COUNTY_PACK, { query: "zzzz-not-a-service" })
  assert.equal(none.length, 0)

  const groups = groupCuratedResources(filterCuratedResources(BROOME_COUNTY_PACK))
  assert.equal(groups.reduce((total, group) => total + group.resources.length, 0), BROOME_COUNTY_PACK.resources.length)
})

test("curated phone display text becomes a tap-to-call link for the first number", () => {
  assert.equal(curatedTelHref("(607) 778-1100"), "tel:6077781100")
  assert.equal(curatedTelHref("24/7 hotline (607) 754-4340 / 1-877-754-4340"), "tel:6077544340")
  assert.equal(curatedTelHref("Call or text 988"), "tel:988")
  assert.equal(curatedTelHref("2-1-1"), "tel:211")
  assert.equal(curatedTelHref(undefined), null)
  assert.equal(curatedTelHref("walk in only"), null)
})

test("curated directory is surfaced on Find Help with honest verification labeling", () => {
  const page = readFileSync("app/help/page.tsx", "utf8")
  const component = readFileSync("components/resources/curated-directory.tsx", "utf8")
  assert.match(page, /CuratedDirectory/)
  assert.match(component, /curatedVerifiedLabel/)
  assert.match(component, /tel:911/)
  assert.match(curatedVerifiedLabel(BROOME_COUNTY_PACK), /Verified .* — call first; funding and eligibility change\./)
  // No location is requested or stored for the curated directory.
  assert.doesNotMatch(component, /geolocation|localStorage|sessionStorage/)
})
