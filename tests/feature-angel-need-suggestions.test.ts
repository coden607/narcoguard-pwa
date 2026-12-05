import { strict as assert } from "node:assert"
import { test } from "node:test"
import { angelNeedSuggestions } from "../lib/angel-need-suggestions"
import { defaultGuardianState, type CheckIn, type GuardianState } from "../lib/guardian-stability"

const dateString = (offset: number) => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

const stateWith = (overrides: Partial<GuardianState>): GuardianState => ({
  ...defaultGuardianState(),
  enabled: true,
  postalCode: "13901",
  ...overrides,
})

test("no recorded need means no suggestions", () => {
  const today: CheckIn = { date: dateString(0), needs: {} }
  assert.deepEqual(angelNeedSuggestions(stateWith({ entries: [today] }), today, new Date(2026, 0, 5, 12, 0, 0)), [])
})

test("food at lunch suggests lunch, sleep at night suggests tonight", () => {
  const lunch: CheckIn = { date: dateString(0), needs: { food: "needs-help" } }
  assert.deepEqual(
    angelNeedSuggestions(stateWith({ entries: [lunch] }), lunch, new Date(2026, 0, 5, 12, 0, 0)).map((item) => item.message),
    ["Find lunch near me"],
  )
  const night: CheckIn = { date: dateString(0), needs: { sleep: "needs-help" } }
  assert.deepEqual(
    angelNeedSuggestions(stateWith({ entries: [night] }), night, new Date(2026, 0, 5, 23, 0, 0)).map((item) => item.message),
    ["I need a place to sleep tonight"],
  )
})

test("suggestions are capped at three and time-boosted needs come first", () => {
  const today: CheckIn = { date: dateString(0), needs: { food: "needs-help", sleep: "needs-help", hygiene: "needs-help", connection: "needs-help" } }
  const messages = angelNeedSuggestions(stateWith({ entries: [today] }), today, new Date(2026, 0, 5, 19, 30, 0)).map((item) => item.message)
  assert.equal(messages.length, 3)
  assert.deepEqual(messages, ["Find dinner near me", "I need a place to sleep tonight", "Find a shower near me"])
})

test("a strong craving suggests treatment support, never an emergency message", () => {
  const today: CheckIn = { date: dateString(0), needs: { treatment: "needs-help" }, craving: "strong" }
  const messages = angelNeedSuggestions(stateWith({ entries: [today] }), today, new Date(2026, 0, 5, 12, 0, 0)).map((item) => item.message)
  assert.deepEqual(messages, ["I need treatment support"])
})
