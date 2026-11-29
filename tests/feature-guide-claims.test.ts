import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("setup does not advertise virtual reality or augmented-reality training", () => {
  const onboarding = readFileSync("components/onboarding/onboarding-flow.tsx", "utf8")
  assert.doesNotMatch(onboarding, /VR simulation|AR-guided/)
  assert.match(onboarding, /href="\/ar"/)
  assert.match(onboarding, /href="\/hero-signup"/)
  assert.match(onboarding, /There is no virtual-reality course/)
  assert.match(onboarding, /stays here, and nobody is notified/)
})

test("the watch page says plainly that nothing shown is a hardware measurement", () => {
  const page = readFileSync("app/watch/page.tsx", "utf8")
  assert.match(page, /Nothing on this page is a measurement from hardware/)
  assert.match(page, /Design goals, not working features/)
  assert.doesNotMatch(page, /simulationPanels/)
})
