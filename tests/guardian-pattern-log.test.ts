import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { defaultGuardianState, PATTERN_SUMMARY_MIN_ANSWERED, readGuardianState, summarizeRecentDays, type CheckIn } from "../lib/guardian-stability"

const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) }
}

const today = new Date().toISOString().slice(0, 10)
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

const entry = (date: string, patch: Partial<CheckIn> = {}): CheckIn => ({ date, needs: {}, ...patch })

test("the check-in reader keeps wake, shower, work, and spending — and drops bad values", () => {
  const store = memory()
  const state = { ...defaultGuardianState(), enabled: true, entries: [
    entry(daysAgo(1), { wokeAt: "07:30", showered: true, worked: false, spentCents: 1250 }),
    entry(daysAgo(2), { wokeAt: "25:99", showered: "yes" as never, spentCents: -5 }),
    entry(daysAgo(3), { spentCents: 999999999 }),
  ] }
  store.setItem("narcoguard_guardian_stability_v2", JSON.stringify(state))
  const read = readGuardianState(store)
  assert.equal(read.entries.length, 3)
  assert.equal(read.entries[0].wokeAt, "07:30")
  assert.equal(read.entries[0].showered, true)
  assert.equal(read.entries[0].worked, false)
  assert.equal(read.entries[0].spentCents, 1250)
  assert.equal(read.entries[1].wokeAt, undefined)
  assert.equal(read.entries[1].showered, undefined)
  assert.equal(read.entries[1].spentCents, undefined)
  assert.equal(read.entries[2].spentCents, undefined)
})

test("the recent-days summary counts only what the person logged, with denominators", () => {
  const entries = [
    entry(daysAgo(1), { showered: true, worked: true, spentCents: 500, wokeAt: "07:00" }),
    entry(daysAgo(2), { showered: true, worked: false, spentCents: 1200, wokeAt: "09:30" }),
    entry(daysAgo(3), { showered: false, spentCents: 0 }),
    entry(daysAgo(4), { worked: true, wokeAt: "06:45" }),
    entry(daysAgo(5), {}),
    entry(daysAgo(30), { showered: true, worked: true, spentCents: 9999, wokeAt: "05:00" }),
  ]
  const summary = summarizeRecentDays(entries)
  assert.ok(summary)
  assert.equal(summary.days, 5)
  assert.equal(summary.showeredYes, 2)
  assert.equal(summary.showeredAnswered, 3)
  assert.equal(summary.workedYes, 2)
  assert.equal(summary.workedAnswered, 3)
  assert.equal(summary.spentTotalCents, 1700)
  assert.equal(summary.spentAnswered, 3)
  assert.equal(summary.wokeAnswered, 3)
  assert.equal(summary.earliestWake, "06:45")
  assert.equal(summary.latestWake, "09:30")
  assert.equal(PATTERN_SUMMARY_MIN_ANSWERED, 5)
})

test("the summary is empty when nothing is logged, and old days fall out of the window", () => {
  assert.equal(summarizeRecentDays([]), null)
  assert.equal(summarizeRecentDays([entry(daysAgo(30), { showered: true })]), null)
  assert.equal(today.length, 10)
})

test("the check-in form records the four new fields and shows the recent-days section", async () => {
  const source = await readFile(new URL("../app/stability/page.tsx", import.meta.url), "utf8")
  for (const field of ["What time did you wake up?", "Showered today?", "Worked today?", "Money spent today"]) {
    assert.match(source, new RegExp(field.replace(/[?]/g, "\\?")))
  }
  assert.match(source, /Your recent days/)
  assert.match(source, /Not enough logged days yet to say/)
  assert.match(source, /Unanswered days are unknown/)
  assert.match(source, /nothing here is a prediction/i)
})
