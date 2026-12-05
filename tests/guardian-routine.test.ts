import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { routineAnchors, wakeBucket } from "../lib/guardian-routine"
import type { CheckIn } from "../lib/guardian-stability"

const entry = (date: string, patch: Partial<CheckIn> = {}): CheckIn => ({ date, needs: {}, ...patch })

const today = new Date().toISOString().slice(0, 10)
const daysAgo = (n: number): string => {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

test("wake times bucket into half-hour windows; invalid values are dropped", () => {
  assert.equal(wakeBucket("07:15"), "7:00–7:30")
  assert.equal(wakeBucket("07:42"), "7:30–8:00")
  assert.equal(wakeBucket("23:59"), "23:30–0:00")
  assert.equal(wakeBucket("7:15"), null)
  assert.equal(wakeBucket("25:00"), null)
  assert.equal(wakeBucket(undefined), null)
})

test("the usual wake window is the most common bucket, with counts", () => {
  const entries = [
    entry(daysAgo(6), { wokeAt: "07:10" }),
    entry(daysAgo(5), { wokeAt: "07:20" }),
    entry(daysAgo(4), { wokeAt: "07:05" }),
    entry(daysAgo(3), { wokeAt: "09:00" }),
    entry(daysAgo(2), { wokeAt: "07:25" }),
    entry(daysAgo(1), { wokeAt: "08:10" }),
    entry(today, { wokeAt: "07:12" }),
  ]
  const anchors = routineAnchors(entries)
  assert.deepEqual(anchors?.usualWake, { label: "7:00–7:30", count: 5, answered: 7 })
})

test("a tie for the wake window goes to the earliest window", () => {
  const entries = [
    entry(daysAgo(5), { wokeAt: "09:05" }),
    entry(daysAgo(4), { wokeAt: "09:10" }),
    entry(daysAgo(3), { wokeAt: "06:05" }),
    entry(daysAgo(2), { wokeAt: "06:10" }),
    entry(daysAgo(1), { wokeAt: "07:00" }),
  ]
  assert.equal(routineAnchors(entries)?.usualWake?.label, "6:00–6:30")
})

test("fewer than 5 answered mornings says nothing about wake time", () => {
  const entries = [entry(daysAgo(3), { wokeAt: "07:10" }), entry(daysAgo(2), { wokeAt: "07:15" })]
  const anchors = routineAnchors(entries)
  assert.equal(anchors?.usualWake, null)
  assert.equal(anchors?.shower, null)
})

test("usual work days are weekdays worked on most answered days that weekday", () => {
  // Three of the same weekday (worked, worked, off) and two of the next
  // weekday (both off). Only the first weekday is a usual work day.
  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  const label = WEEKDAYS[new Date(`${today}T00:00:00Z`).getUTCDay()]
  const entries = [
    entry(daysAgo(14), { worked: true }),
    entry(daysAgo(7), { worked: true }),
    entry(daysAgo(0), { worked: false }),
    entry(daysAgo(13), { worked: false }),
    entry(daysAgo(6), { worked: false }),
  ]
  const anchors = routineAnchors(entries)
  assert.deepEqual(anchors?.workDays, [{ day: label, worked: 2, answered: 3 }])
})

test("the shower anchor counts yes against answered days", () => {
  const entries = [
    entry(daysAgo(5), { showered: true }),
    entry(daysAgo(4), { showered: true }),
    entry(daysAgo(3), { showered: false }),
    entry(daysAgo(2), { showered: true }),
    entry(daysAgo(1), { showered: true }),
    entry(today),
  ]
  assert.deepEqual(routineAnchors(entries)?.shower, { yes: 4, answered: 5 })
})

test("no entries in the window means no anchors at all", () => {
  assert.equal(routineAnchors([]), null)
  assert.equal(routineAnchors([entry(daysAgo(60), { wokeAt: "07:10", showered: true, worked: true })]), null)
})

test("the stability page renders the routine section with honest copy", async () => {
  const source = await readFile(new URL("../app/stability/page.tsx", import.meta.url), "utf8")
  assert.match(source, /data-testid="guardian-routine"/)
  assert.match(source, /routineAnchors\(state\.entries\)/)
  assert.match(source, /Not enough history yet/)
  assert.match(source, /doesn.t predict tomorrow/)
  assert.doesNotMatch(source, /will wake|likely|probably wake/)
})
