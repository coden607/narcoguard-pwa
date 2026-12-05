import { strict as assert } from "node:assert"
import { existsSync, readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path: string) => readFileSync(path, "utf8")

test("fundraising surfaces use approved titanium 3D visuals and bounded copy", () => {
  const fund = read("app/fund/page.tsx")
  assert.match(fund, /ng-rev5-hero-titanium\.jpg/)
  assert.match(fund, /ng-rev5-exploded-titanium\.jpg/)
  assert.match(fund, /manufacturing CAD and internal fit remain unverified/)
  assert.match(fund, /titanium link bracelet with solar cells integrated into the band/)
  assert.doesNotMatch(fund, /ng-titanium-3d\.png/)
  assert.doesNotMatch(fund, /ng-sizes-render\.jpg/)
  assert.doesNotMatch(fund, /watch-on-wrist-lifestyle\.jpg/)
  assert.doesNotMatch(fund, /ng-watch-hero\.jpg/)
  assert.doesNotMatch(fund, /ng-exploded-view\.jpg/)
  assert.doesNotMatch(fund, /women(?:&apos;|')s fit/i)
})

test("the Rev 5 BOM and design model live only in the private hardware repo", () => {
  for (const path of ["lib/watch-bom.ts", "lib/watch-design.ts", "lib/watch-geometry.ts", "lib/watch-components.ts", "lib/watch-rev5.ts", "docs/NG-BOM.md", "scripts/validate-watch-design.ts"]) {
    assert.equal(existsSync(path), false, path)
  }
})

test("installed PWA refreshes Support and icon URLs with shell v17", () => {
  const sw = read("public/sw.js")
  const manifest = read("app/manifest.ts")
  assert.match(sw, /narcoguard-shell-v22/)
  assert.match(sw, /"\/fund"/)
  assert.match(sw, /icon-192\.png\?v=9/)
  assert.match(manifest, /icon-192\.png\?v=9/)
  assert.match(manifest, /icon-512\.png\?v=9/)
})
