import assert from "node:assert/strict"
import { test } from "node:test"
import { GOALS_STORAGE_KEY, rankForGoals, readGoals, saveGoals, validateGoals } from "../lib/goal-resource-ranking"
import type { NearbyResource } from "../lib/resource-finder"
import { defaultResourcePreferences } from "../lib/resource-personalization"

const item = (kind: NearbyResource["kind"], distanceMiles: number): NearbyResource =>
  ({ name: kind, kind, distanceMiles, source: "OpenStreetMap contributors" })
test("invalid and duplicated goals are removed", () => {
  assert.deepEqual(validateGoals(["find-work", "find-work", "fake", null, "food-today"]), ["find-work", "food-today"])
})
test("goals remain on device and can be erased", () => {
  const map = new Map<string, string>()
  const store = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value) }, removeItem: (key: string) => { map.delete(key) } }
  saveGoals(store, ["safe-place"])
  assert.deepEqual(readGoals(store), ["safe-place"])
  assert.equal(map.has(GOALS_STORAGE_KEY), true)
  saveGoals(store, [])
  assert.deepEqual(readGoals(store), [])
  assert.equal(map.has(GOALS_STORAGE_KEY), false)
  store.setItem(GOALS_STORAGE_KEY, "broken json")
  assert.deepEqual(readGoals(store), [])
})
test("explicit work goal prioritizes jobs without hiding other essentials", () => {
  const result = rankForGoals([item("food", 1), item("jobs", 4), item("clinic", 2)], defaultResourcePreferences(), [], ["find-work"])
  assert.deepEqual(result.map((x) => x.kind), ["jobs", "food", "clinic"])
})
test("no goal retains nearest-first ordering", () => {
  const result = rankForGoals([item("jobs", 4), item("food", 1)], defaultResourcePreferences(), [], [])
  assert.deepEqual(result.map((x) => x.kind), ["food", "jobs"])
})
test("closed resources and distance limits remain enforced", () => {
  const prefs = { ...defaultResourcePreferences(), maxDistanceMiles: 3 }
  const result = rankForGoals([item("jobs", 4), item("food", 1)], prefs, [], ["find-work"])
  assert.deepEqual(result.map((x) => x.kind), ["food"])
})
