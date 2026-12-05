import { test } from "node:test"
import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import React from "react"
import EmergencySheetPage from "../app/emergency-sheet/page"
import { OVERDOSE_STEPS } from "../components/emergency/overdose-steps"

test("the emergency sheet lists the numbers and steps for a fridge or glovebox", () => {
  const html = renderToStaticMarkup(<EmergencySheetPage />)
  for (const item of ["911", "988", "211", "1-800-484-3731", "My emergency sheet"]) {
    assert.ok(html.includes(item), `${item} must be on the sheet`)
  }
  for (const step of OVERDOSE_STEPS) {
    // Static markup escapes apostrophes as &#x27;.
    assert.ok(html.includes(step.replace(/'/g, "&#x27;")), `overdose step must be on the sheet: ${step}`)
  }
  assert.match(html, /Print this sheet/)
  assert.match(html, /call 911/i)
})

test("the sheet has write-in space and never promises an outcome", () => {
  const html = renderToStaticMarkup(<EmergencySheetPage />)
  for (const label of ["People to call", "Medications, allergies, and conditions", "Where my naloxone kit is kept", "My crisis plan"]) {
    assert.ok(html.includes(label), `${label} must be on the sheet`)
  }
  assert.match(html, /not a medical device/i)
  assert.doesNotMatch(html, /guarantee/i)
})

test("the sheet renders with no contacts stored", () => {
  const html = renderToStaticMarkup(<EmergencySheetPage />)
  assert.match(html, /No confirmed contacts in the app yet/)
})
