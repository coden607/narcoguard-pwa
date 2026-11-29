// Copyright (c) 2026 Stephen Blanford / NarcoGuard. All rights reserved. Not licensed under MIT.

import { strict as assert } from "node:assert"
import { existsSync, readFileSync } from "node:fs"
import { test } from "node:test"

test("manufacturing sources are not in the public tree", () => {
  assert.equal(existsSync("hardware/cad"), false)
  assert.equal(existsSync("hardware/pcb"), false)
  assert.equal(existsSync("hardware/fab"), false)
})

test("the public license excludes new watch hardware from the MIT grant", () => {
  const license = readFileSync("LICENSE", "utf8")
  const pkg = JSON.parse(readFileSync("package.json", "utf8"))
  assert.match(license, /2026-11-18/)
  assert.match(license, /excluded from the MIT/)
  assert.equal(pkg.license, "SEE LICENSE IN LICENSE")
  // The design model, BOM and geometry moved to the private coden607/narcoguard-hardware repo.
  for (const path of ["lib/watch-bom.ts", "lib/watch-design.ts", "lib/watch-geometry.ts", "lib/watch-components.ts", "lib/watch-rev5.ts", "docs/NG-BOM.md"]) {
    assert.equal(existsSync(path), false, path)
  }
})

test("engineering blueprints are not served from the public site", () => {
  for (const path of ["public/images/ng46-rev5-blueprint.svg", "public/images/ng40-rev5-blueprint.svg", "public/images/ng-blueprint.jpg"]) {
    assert.equal(existsSync(path), false, path)
  }
})
