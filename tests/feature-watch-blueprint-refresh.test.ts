import { strict as assert } from "node:assert"
import { existsSync, readFileSync } from "node:fs"
import { test } from "node:test"

// The public /watch page is a concept page. Dimensions, battery capacity, part numbers, parts
// costs, CAD and PCB detail stay in the private hardware repository.
test("the public watch page shows concept renders without engineering detail", () => {
  const sw = readFileSync("public/sw.js", "utf8")
  const watch = readFileSync("app/watch/page.tsx", "utf8")

  assert.match(sw, /"\/watch"/)
  assert.match(sw, /narcoguard-shell-v21/)
  assert.match(watch, /ng-rev5-hero-titanium\.jpg\?rev=titanium-solar-2026-11-18/)
  // Fully assembled finished-product renders; no exploded internals on the public watch page.
  for (const render of ["ng-finished-ng46-titanium", "ng-finished-ng40-rose", "ng-finished-caseback"]) {
    assert.match(watch, new RegExp(`${render}\\.jpg`))
    assert.equal(existsSync(`public/images/${render}.jpg`), true, render)
  }
  assert.doesNotMatch(watch, /exploded/i)
  assert.match(watch, /Concept render/)
  assert.match(watch, /Two size concepts/)
  assert.match(watch, /premium solid metal titanium link bracelet with solar cells integrated into the band/)
  assert.match(watch, /<HoloWatchShowcase/)

  for (const banned of [
    /\bmAh\b/, /\b\d+(\.\d+)? ?mm\b/, /partNumber/, /\bBOM\b/, /Bill of Materials/i, /unit ?cost/i,
    /watch-bom|watch-design|watch-geometry|watch-components|watch-rev5/, /EngineeringDrawing|Watch3D/,
    /Snapdragon|RedCap|nRF|MAX86|SDX35|PCBWay|Gerber/i, /rev5-blueprint|ng-blueprint\.jpg/,
  ]) {
    assert.doesNotMatch(watch, banned, String(banned))
  }
  for (const removed of ["components/watch/watch-3d.tsx", "components/watch/engineering-drawing.tsx"]) {
    assert.equal(existsSync(removed), false, removed)
  }
})
