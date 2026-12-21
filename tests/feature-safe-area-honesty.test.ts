import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("installed PWA header and overlays clear the notch safe area", () => {
  const css = readFileSync("app/globals.css", "utf8")
  assert.match(css, /\.site-header \{[^}]*padding-top: env\(safe-area-inset-top/)
  assert.match(css, /\.site-header \{[^}]*padding-left: env\(safe-area-inset-left/)
  assert.match(css, /section\.alarm-overlay \{[^}]*env\(safe-area-inset-top/)
  assert.match(css, /\[class~="fixed"\]\[class~="inset-0"\] \{[^}]*env\(safe-area-inset-bottom/)
  assert.match(css, /min-height: 100dvh/)
})

test("never-use-alone re-arms audio after reload and states iOS limits", () => {
  const source = readFileSync("components/harm-reduction/check-on-me-timer.tsx", "utf8")
  assert.match(source, /ensureAudio/)
  assert.match(source, /addEventListener\("pointerdown", unlock\)/)
  assert.match(source, /visibilitychange", onVisible/)
  assert.match(source, /Tap here to turn on the alarm sound/)
  assert.match(source, /if iOS suspends or closes this app, nothing fires until it is reopened/)
  assert.match(source, /contacts no one automatically/)
})

test("hero status does not claim a live network with zero heroes on call", () => {
  const source = readFileSync("components/hero/hero-network-status.tsx", "utf8")
  assert.match(source, /hasCoverage = networkLive && onCallCount !== null && onCallCount > 0/)
  assert.match(source, /Switched on, but no Heroes on call right now — call 911/)
  assert.doesNotMatch(source, /networkLive \? "Live network"/)
})
