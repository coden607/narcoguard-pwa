import { strict as assert } from "node:assert"
import { test } from "node:test"
import { orderKindsByTime, sortResourcesByOpenNow, timeBoostsForNeeds, timeOfDayFor } from "../lib/time-aware-needs"
import type { NearbyResource } from "../lib/resource-finder"

const MONDAY_NOON = new Date(2026, 0, 5, 12, 0, 0)
const MONDAY_EVENING = new Date(2026, 0, 5, 19, 30, 0)
const MONDAY_NIGHT = new Date(2026, 0, 5, 23, 30, 0)
const MONDAY_MORNING = new Date(2026, 0, 5, 8, 0, 0)

const resource = (overrides: Partial<NearbyResource> & { name: string }): NearbyResource => ({
  kind: "food",
  source: "OpenStreetMap contributors",
  ...overrides,
})

test("time of day buckets follow local hours", () => {
  assert.equal(timeOfDayFor(new Date(2026, 0, 5, 7, 0, 0)), "morning")
  assert.equal(timeOfDayFor(new Date(2026, 0, 5, 12, 0, 0)), "midday")
  assert.equal(timeOfDayFor(new Date(2026, 0, 5, 15, 0, 0)), "afternoon")
  assert.equal(timeOfDayFor(new Date(2026, 0, 5, 19, 0, 0)), "evening")
  assert.equal(timeOfDayFor(new Date(2026, 0, 5, 23, 0, 0)), "night")
  assert.equal(timeOfDayFor(new Date(2026, 0, 5, 3, 0, 0)), "night")
})

test("food is boosted around meal times, not between them", () => {
  const lunch = timeBoostsForNeeds(["food"], MONDAY_NOON)
  assert.equal(lunch.length, 1)
  assert.equal(lunch[0].need, "food")
  assert.match(lunch[0].reason, /lunchtime/)
  assert.deepEqual(timeBoostsForNeeds(["food"], new Date(2026, 0, 5, 15, 0, 0)), [])
})

test("shelter is boosted in the evening and at night", () => {
  const evening = timeBoostsForNeeds(["sleep"], MONDAY_EVENING)
  assert.equal(evening.length, 1)
  assert.match(evening[0].reason, /day is ending/)
  const night = timeBoostsForNeeds(["safePlace"], MONDAY_NIGHT)
  assert.equal(night.length, 1)
  assert.match(night[0].reason, /late/)
  assert.deepEqual(timeBoostsForNeeds(["sleep"], MONDAY_NOON), [])
})

test("a short night boosts rest in the morning, and hygiene boosts in the morning", () => {
  const boosts = timeBoostsForNeeds(["sleep", "hygiene"], MONDAY_MORNING, { sleepHours: 4 })
  assert.deepEqual(boosts.map((boost) => boost.need), ["sleep", "hygiene"])
  assert.deepEqual(timeBoostsForNeeds(["sleep"], MONDAY_MORNING, { sleepHours: 7 }), [])
})

test("a strong craving boosts treatment first and names 988", () => {
  const boosts = timeBoostsForNeeds(["treatment"], MONDAY_NOON, { cravingStrong: true })
  assert.equal(boosts.length, 1)
  assert.match(boosts[0].reason, /988/)
  assert.deepEqual(timeBoostsForNeeds(["treatment"], MONDAY_NOON), [])
})

test("boosts never invent a need and never touch the emergency kind", () => {
  const boosts = timeBoostsForNeeds(["food", "sleep", "treatment"], MONDAY_NIGHT, { cravingStrong: true })
  assert.ok(boosts.every((boost) => ["food", "sleep", "treatment"].includes(boost.need)))
  assert.ok(boosts.flatMap((boost) => boost.kinds).every((kind) => kind !== "emergency"))
  assert.deepEqual(timeBoostsForNeeds([], MONDAY_NIGHT, { cravingStrong: true }), [])
})

test("kind order keeps Maslow levels and moves boosted kinds to the front of their level", () => {
  const kinds = ["shelter", "food", "quick-meal", "community", "treatment"] as const
  const boosts = timeBoostsForNeeds(["food", "sleep"], MONDAY_EVENING)
  const ordered = orderKindsByTime([...kinds], boosts)
  // Physiological level first, boosted kinds keep Maslow order inside it; connection level after.
  assert.deepEqual(ordered, ["food", "quick-meal", "shelter", "treatment", "community"])
  // A boosted kind moves ahead of an unboosted kind in the same level.
  assert.deepEqual(orderKindsByTime(["water", "shelter", "food"], boosts), ["food", "shelter", "water"])
})

test("open-now sorting puts open first, unknown next, closed last, and drops nothing", () => {
  const open = resource({ name: "Open pantry", hours: "Mo-Fr 09:00-17:00" })
  const unknown = resource({ name: "No hours pantry" })
  const closed = resource({ name: "Closed pantry", hours: "Mo-Fr 09:00-10:00" })
  const sorted = sortResourcesByOpenNow([closed, unknown, open], MONDAY_NOON)
  assert.deepEqual(sorted.map((item) => item.name), ["Open pantry", "No hours pantry", "Closed pantry"])
  const treatment = resource({ name: "Clinic", kind: "treatment" })
  assert.deepEqual(sortResourcesByOpenNow([treatment, open], MONDAY_NOON).map((item) => item.name), ["Open pantry", "Clinic"])
})
