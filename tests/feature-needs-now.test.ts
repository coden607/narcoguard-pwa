import { strict as assert } from "node:assert"
import { test } from "node:test"
import { defaultGuardianState, type CheckIn, type GuardianState } from "../lib/guardian-stability"
import { needsNowFor } from "../lib/needs-now"

const dateString = (offset: number) => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}
const NOON = new Date(2026, 0, 5, 12, 0, 0)

const stateWith = (overrides: Partial<GuardianState>): GuardianState => ({
  ...defaultGuardianState(),
  enabled: true,
  postalCode: "13901",
  ...overrides,
})

test("nothing surfaces when the planner is off, paused, or has no ZIP", () => {
  const today: CheckIn = { date: dateString(0), needs: { food: "needs-help" } }
  assert.deepEqual(needsNowFor(defaultGuardianState(), today, NOON).needs, [])
  assert.deepEqual(needsNowFor(stateWith({ paused: true }), today, NOON).needs, [])
  assert.deepEqual(needsNowFor(stateWith({ postalCode: "" }), today, NOON).needs, [])
})

test("a recorded need at lunchtime surfaces with a food boost", () => {
  const today: CheckIn = { date: dateString(0), needs: { food: "needs-help" } }
  const result = needsNowFor(stateWith({ entries: [today] }), today, NOON)
  assert.equal(result.zip, "13901")
  assert.deepEqual(result.needs, ["food"])
  assert.equal(result.boosts.length, 1)
  assert.match(result.boosts[0].reason, /lunchtime/)
})

test("a repeated unmet need surfaces proactively even when today is unanswered", () => {
  const entries: CheckIn[] = [
    { date: dateString(-2), needs: { sleep: "needs-help" } },
    { date: dateString(-1), needs: { sleep: "needs-help" } },
    { date: dateString(0), needs: {} },
  ]
  const result = needsNowFor(stateWith({ entries }), entries[2], new Date(2026, 0, 5, 19, 30, 0))
  assert.deepEqual(result.needs, ["sleep"])
  assert.equal(result.boosts.length, 1)
  assert.match(result.boosts[0].reason, /day is ending/)
})

test("no recorded or cued need means nothing surfaces", () => {
  const today: CheckIn = { date: dateString(0), needs: { food: "met" } }
  assert.deepEqual(needsNowFor(stateWith({ entries: [today] }), today, NOON).needs, [])
})
