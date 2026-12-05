import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { budgetFoodOptions, foodBudgetLabel, WALK_MINUTES_PER_MILE_EACH_WAY } from "../lib/guardian-food-budget"
import { defaultGuardianState, readGuardianState } from "../lib/guardian-stability"

const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) }
}

test("the food budget label states the budget plainly, including $0", () => {
  assert.equal(foodBudgetLabel(undefined), "No food budget set yet.")
  assert.equal(foodBudgetLabel(0), "Your food budget today is $0 — the free options below cost nothing.")
  assert.equal(foodBudgetLabel(1000), "Your food budget today is $10. Free options cost nothing; check prices before buying.")
})

test("the reader keeps a valid food budget and drops bad values", () => {
  const store = memory()
  const state = { ...defaultGuardianState(), enabled: true, foodBudgetCents: 1500 }
  store.setItem("narcoguard_guardian_stability_v2", JSON.stringify(state))
  assert.equal(readGuardianState(store).foodBudgetCents, 1500)

  const bad = memory()
  bad.setItem("narcoguard_guardian_stability_v2", JSON.stringify({ ...defaultGuardianState(), enabled: true, foodBudgetCents: -50 }))
  assert.equal(readGuardianState(bad).foodBudgetCents, undefined)

  const huge = memory()
  huge.setItem("narcoguard_guardian_stability_v2", JSON.stringify({ ...defaultGuardianState(), enabled: true, foodBudgetCents: 999999999 }))
  assert.equal(readGuardianState(huge).foodBudgetCents, undefined)
})

test("free food options come first and carry the free marker", () => {
  const options = budgetFoodOptions("13901")
  assert.ok(options.length >= 2)
  assert.ok(options[0].free)
  assert.ok(options.some((option) => option.title.includes("Feeding America") && option.free))
  assert.ok(options.some((option) => option.title.includes("211") && option.free))
  assert.equal(WALK_MINUTES_PER_MILE_EACH_WAY, 20)
})

test("the stability page renders the food budget card with its honesty line", async () => {
  const source = await readFile(new URL("../app/stability/page.tsx", import.meta.url), "utf8")
  assert.match(source, /data-testid="guardian-food-budget"/)
  assert.match(source, /Food budget for today/)
  assert.match(source, /foodBudgetLabel\(state\.foodBudgetCents\)/)
  assert.match(source, /check prices before you buy/i)
})
