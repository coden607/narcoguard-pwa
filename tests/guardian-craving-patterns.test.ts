import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { cravingDayPatterns } from "../lib/guardian-craving-patterns"
import type { CheckIn } from "../lib/guardian-stability"

const entry = (date: string, patch: Partial<CheckIn> = {}): CheckIn => ({ date, needs: {}, ...patch })
const meal = (kind: "breakfast" | "lunch") => ({ id: `m-${kind}`, kind })

const today = new Date().toISOString().slice(0, 10)
const daysAgo = (n: number): string => {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

test("craving days are compared with no-craving days, factor by factor", () => {
  const entries = [
    entry(daysAgo(9), { craving: "strong", meals: [meal("lunch")], showered: false, worked: false, sleepHours: 4 }),
    entry(daysAgo(8), { craving: "some", meals: [meal("breakfast")], showered: true, worked: true, sleepHours: 7 }),
    entry(daysAgo(7), { craving: "strong", meals: [meal("lunch")], showered: false, worked: false, sleepHours: 5 }),
    entry(daysAgo(6), { craving: "none", meals: [meal("breakfast")], showered: true, worked: true, sleepHours: 8 }),
    entry(daysAgo(5), { craving: "none", meals: [meal("breakfast")], showered: true, worked: true, sleepHours: 7 }),
    entry(daysAgo(4), { craving: "none", meals: [meal("lunch")], showered: false, worked: false, sleepHours: 6 }),
    entry(daysAgo(3), { craving: "none", meals: [meal("breakfast")], showered: true, worked: true, sleepHours: 8 }),
  ]
  const result = cravingDayPatterns(entries)
  assert.equal(result?.cravingDays, 3)
  assert.equal(result?.plainDays, 4)
  const breakfast = result?.factors.find((factor) => factor.label === "Breakfast logged")
  assert.deepEqual(
    { cravingYes: breakfast?.cravingYes, cravingAnswered: breakfast?.cravingAnswered, plainYes: breakfast?.plainYes, plainAnswered: breakfast?.plainAnswered },
    { cravingYes: 1, cravingAnswered: 3, plainYes: 3, plainAnswered: 4 },
  )
  const sleep = result?.factors.find((factor) => factor.label === "Slept under 6 hours")
  assert.deepEqual(
    { cravingYes: sleep?.cravingYes, cravingAnswered: sleep?.cravingAnswered, plainYes: sleep?.plainYes, plainAnswered: sleep?.plainAnswered },
    { cravingYes: 2, cravingAnswered: 3, plainYes: 0, plainAnswered: 4 },
  )
})

test("days with no craving answer are excluded from both groups", () => {
  const entries = [
    entry(daysAgo(6), { craving: "strong", meals: [meal("breakfast")] }),
    entry(daysAgo(5), { craving: "strong", meals: [meal("breakfast")] }),
    entry(daysAgo(4), { craving: "some", meals: [meal("breakfast")] }),
    entry(daysAgo(3), { meals: [meal("breakfast")] }),
    entry(daysAgo(2), { craving: "none", meals: [meal("breakfast")] }),
    entry(daysAgo(1), { craving: "none", meals: [meal("breakfast")] }),
    entry(today, { craving: "none", meals: [meal("breakfast")] }),
  ]
  const result = cravingDayPatterns(entries)
  assert.equal(result?.cravingDays, 3)
  assert.equal(result?.plainDays, 3)
})

test("fewer than 3 days in either group says nothing", () => {
  const entries = [
    entry(daysAgo(5), { craving: "strong", meals: [meal("breakfast")] }),
    entry(daysAgo(4), { craving: "strong", meals: [meal("breakfast")] }),
    entry(daysAgo(3), { craving: "none", meals: [meal("breakfast")] }),
    entry(daysAgo(2), { craving: "none", meals: [meal("breakfast")] }),
    entry(daysAgo(1), { craving: "none", meals: [meal("breakfast")] }),
  ]
  assert.equal(cravingDayPatterns(entries), null)
  assert.equal(cravingDayPatterns([]), null)
})

test("a factor with too few answered days in either group is left out", () => {
  const entries = [
    entry(daysAgo(6), { craving: "strong", meals: [meal("breakfast")] }),
    entry(daysAgo(5), { craving: "strong", meals: [meal("breakfast")] }),
    entry(daysAgo(4), { craving: "some", meals: [meal("breakfast")] }),
    entry(daysAgo(3), { craving: "none", meals: [meal("breakfast")], showered: true }),
    entry(daysAgo(2), { craving: "none", meals: [meal("breakfast")] }),
    entry(daysAgo(1), { craving: "none", meals: [meal("breakfast")] }),
  ]
  const result = cravingDayPatterns(entries)
  assert.equal(result?.factors.some((factor) => factor.label === "Showered"), false)
  assert.equal(result?.factors.some((factor) => factor.label === "Breakfast logged"), true)
})

test("the stability page renders the craving-patterns section with honest copy", async () => {
  const source = await readFile(new URL("../app/stability/page.tsx", import.meta.url), "utf8")
  assert.match(source, /data-testid="guardian-craving-patterns"/)
  assert.match(source, /cravingDayPatterns\(state\.entries\)/)
  assert.match(source, /Not enough history yet/)
  assert.match(source, /doesn.t prove one thing caused the other/)
  assert.doesNotMatch(source, /more likely|chance of (a )?craving|caused your craving/)
})
