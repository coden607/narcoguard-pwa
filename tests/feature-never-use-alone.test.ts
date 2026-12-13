import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { checkInSession, parseSession, phaseAt, serializeSession, startSession } from "../lib/check-on-me"

test("a session checks in repeatedly until explicitly ended", () => {
  const session = startSession(0, 10)
  assert.equal(session.endsAt, 600_000)
  assert.equal(session.checkIns, 0)
  const once = checkInSession(session, 500_000)
  assert.equal(once.endsAt, 1_100_000)
  assert.equal(once.checkIns, 1)
  assert.equal(once.startedAt, 0)
  const twice = checkInSession(once, 1_000_000)
  assert.equal(twice.checkIns, 2)
  assert.equal(phaseAt(twice.endsAt, twice.endsAt), "alarm")
})

test("invalid intervals fall back to the default", () => {
  assert.equal(startSession(0, 7).intervalMin, 10)
  assert.equal(startSession(0, 5).intervalMin, 5)
})

test("sessions survive reload via local storage serialization only", () => {
  const session = checkInSession(startSession(1000, 15), 2000)
  assert.deepEqual(parseSession(serializeSession(session)), session)
  assert.equal(serializeSession(null), null)
  assert.equal(parseSession(null), null)
  assert.equal(parseSession("not json"), null)
  assert.equal(parseSession(JSON.stringify({ startedAt: 0, endsAt: 1, intervalMin: 7, checkIns: 0 })), null)
  assert.equal(parseSession(JSON.stringify({ startedAt: "0", endsAt: 1, intervalMin: 10, checkIns: 0 })), null)
})

test("escalation is honest: alarm, 911, naloxone, hotline, no automatic contact", () => {
  const component = readFileSync("components/harm-reduction/check-on-me-timer.tsx", "utf8")
  assert.match(component, /tel:911/)
  assert.match(component, /Give naloxone/)
  assert.match(component, /NEVER_USE_ALONE/)
  assert.match(component, /contacts no one automatically/)
  assert.match(component, /not a monitored dispatch service/)
  assert.match(component, /No one is guaranteed to respond/)
  assert.match(component, /End session/)
  assert.match(component, /done and okay/)
  assert.doesNotMatch(component, /fetch\(|sendBeacon|XMLHttpRequest/)
})

test("the page frames it as a never-use-alone session with safer options first", () => {
  const page = readFileSync("app/check-on-me/page.tsx", "utf8")
  assert.match(page, /[Nn]ever-use-alone/)
  assert.match(page, /911/)
})
