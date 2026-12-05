import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { streakDays, streaks } from "../lib/guardian-streaks"
import type { CheckIn, PlanItem } from "../lib/guardian-stability"

const entry = (date: string, patch: Partial<CheckIn> = {}): CheckIn => ({ date, needs: {}, ...patch })
const meal = (kind: "breakfast" | "lunch") => ({ id: `m-${kind}`, kind })
const item = (date: string, done: boolean): PlanItem => ({ id: `p-${date}-${done}`, date, title: "Task", done })

const today = new Date().toISOString().slice(0, 10)
const daysAgo = (n: number): string => {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

test("a streak counts consecutive matching days back from today", () => {
  const entries = [
    entry(daysAgo(4), { meals: [meal("breakfast")] }),
    entry(daysAgo(3), { meals: [meal("breakfast")] }),
    entry(daysAgo(2), { meals: [meal("lunch")] }),
    entry(daysAgo(1), { meals: [meal("breakfast")] }),
    entry(today, { meals: [meal("breakfast")] }),
  ]
  assert.equal(streakDays(entries, { date: today, matches: (e) => !!e.meals?.some((m) => m.kind === "breakfast") }), 2)
  assert.equal(streakDays(entries, { date: today, matches: () => true }), 5)
})

test("when today has no entry yet the streak counts back from yesterday", () => {
  const entries = [entry(daysAgo(3)), entry(daysAgo(2)), entry(daysAgo(1))]
  assert.equal(streakDays(entries, { date: today, matches: () => true }), 3)
  assert.equal(streakDays([entry(daysAgo(5)), entry(daysAgo(1))], { date: today, matches: () => true }), 1)
  assert.equal(streakDays([], { date: today, matches: () => true }), 0)
})

test("the three streaks read check-ins, breakfast and completed plan items", () => {
  const entries = [
    entry(daysAgo(2), { meals: [meal("breakfast")] }),
    entry(daysAgo(1), { meals: [meal("breakfast")] }),
    entry(today, { meals: [meal("lunch")] }),
  ]
  const plan = [item(daysAgo(2), true), item(daysAgo(1), true), item(today, false)]
  const result = streaks(entries, plan, { date: today })
  assert.equal(result.checkInDays, 3)
  assert.equal(result.breakfastDays, 0)
  // Today has an entry but its plan item is undone, so the plan streak stops
  // at today — same as breakfast stopping when today logged lunch instead.
  // The only grace is a day with no entry at all, which counts back from
  // yesterday; an undone item is a day that doesn't match, not a missing day.
  assert.equal(result.planDoneDays, 0)
})

test("the stability page renders the streaks section without any shaming language", async () => {
  const source = await readFile(new URL("../app/stability/page.tsx", import.meta.url), "utf8")
  assert.match(source, /data-testid="guardian-streaks"/)
  assert.match(source, /streaks\(state\.entries, state\.plan/)
  assert.match(source, /no streak yet/i)
  assert.match(source, /isn.t a failure/i)
  assert.doesNotMatch(source, /broke your streak/i)
})
