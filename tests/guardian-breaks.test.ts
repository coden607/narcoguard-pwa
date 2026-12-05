import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { breakWindow, isBreakItem, minutesBetween, nextTimedItem } from "../lib/guardian-breaks"
import type { PlanItem } from "../lib/guardian-stability"

const item = (date: string, patch: Partial<PlanItem> = {}): PlanItem => ({
  id: `id-${date}-${patch.title ?? "item"}`, date, title: "Task", done: false, ...patch,
})

const today = new Date().toISOString().slice(0, 10)

test("the next timed item is the earliest undone one at or after now", () => {
  const plan = [
    item(today, { title: "Done already", time: "08:00", done: true }),
    item(today, { title: "Past item", time: "07:00" }),
    item(today, { title: "Work shift", time: "14:00", kind: "appointment" }),
    item(today, { title: "Call the clinic", time: "09:30", kind: "appointment" }),
    item(today, { title: "No time at all" }),
  ]
  const next = nextTimedItem(plan, { date: today, time: "09:00" })
  assert.ok(next)
  assert.equal(next.title, "Call the clinic")
  assert.equal(nextTimedItem(plan, { date: today, time: "15:00" }), null)
})

test("minutes between two clock times never go negative", () => {
  assert.equal(minutesBetween("09:00", "09:30"), 30)
  assert.equal(minutesBetween("09:30", "12:00"), 150)
  assert.equal(minutesBetween("12:00", "09:00"), 0)
})

test("a plan item called a break, lunch, meal, rest or pause counts as a break", () => {
  assert.equal(isBreakItem(item(today, { title: "Lunch break" })), true)
  assert.equal(isBreakItem(item(today, { title: "Rest" })), true)
  assert.equal(isBreakItem(item(today, { title: "Work shift" })), false)
})

test("the break window names the gap and what could fit in it", () => {
  const long = breakWindow(
    [item(today, { title: "Lunch break", time: "12:30" })],
    { date: today, time: "11:30" },
  )
  assert.ok(long)
  assert.equal(long.minutesUntil, 60)
  assert.equal(long.isBreak, true)
  assert.ok(long.fits.includes("a sit-down meal"))

  const short = breakWindow(
    [item(today, { title: "Pharmacy pickup", time: "10:10" })],
    { date: today, time: "10:00" },
  )
  assert.ok(short)
  assert.equal(short.minutesUntil, 10)
  assert.equal(short.isBreak, false)
  assert.ok(short.fits.includes("a short pause"))

  assert.equal(breakWindow([], { date: today, time: "10:00" }), null)
  assert.equal(
    breakWindow([item(today, { title: "No time" })], { date: today, time: "10:00" }),
    null,
  )
})

test("the stability page renders the break window section", async () => {
  const source = await readFile(new URL("../app/stability/page.tsx", import.meta.url), "utf8")
  assert.match(source, /data-testid="guardian-breaks"/)
  assert.match(source, /breakWindow\(state\.plan/)
  assert.match(source, /doesn.t know travel times/i)
})
