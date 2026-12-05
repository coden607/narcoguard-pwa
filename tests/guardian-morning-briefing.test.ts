import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { briefingKind, buildBriefing, shiftDate, type Briefing } from "../lib/guardian-briefing"
import type { CheckIn, PlanItem } from "../lib/guardian-stability"

const entry = (date: string, patch: Partial<CheckIn> = {}): CheckIn => ({ date, needs: {}, ...patch })
const item = (date: string, patch: Partial<PlanItem> = {}): PlanItem => ({
  id: `id-${date}-${patch.title ?? "item"}`, date, title: "Task", done: false, ...patch,
})

const today = new Date().toISOString().slice(0, 10)
const yesterday = shiftDate(today, -1)
const tomorrow = shiftDate(today, 1)

const texts = (briefing: Briefing): string[] => briefing.lines.map((line) => line.text)

test("the briefing kind follows the time of day", () => {
  assert.equal(briefingKind("06:30"), "morning")
  assert.equal(briefingKind("11:59"), "morning")
  assert.equal(briefingKind("12:00"), "midday")
  assert.equal(briefingKind("16:59"), "midday")
  assert.equal(briefingKind("17:00"), "evening")
  assert.equal(briefingKind("23:30"), "evening")
})

test("the morning briefing reports last night's sleep and today's plan, sorted by time", () => {
  const briefing = buildBriefing(
    [entry(yesterday, { sleepHours: 6, mood: "okay", craving: "some" }), entry(today, { needs: {} })],
    [
      item(today, { title: "Work shift", time: "14:00", kind: "appointment" }),
      item(today, { title: "Call the clinic", time: "09:00", kind: "appointment" }),
      item(today, { title: "Buy groceries" }),
    ],
    { date: today, time: "08:15" },
  )
  assert.equal(briefing.kind, "morning")
  assert.equal(briefing.heading, "Morning briefing")
  assert.ok(texts(briefing).some((text) => text.includes("about 6 hours of sleep last night")))
  assert.ok(texts(briefing).some((text) => text.includes("mood okay") && text.includes("craving some")))
  const planLine = texts(briefing).find((text) => text.startsWith("Today:"))
  assert.ok(planLine)
  assert.ok(planLine.indexOf("Call the clinic at 09:00") < planLine.indexOf("Work shift at 14:00"))
  assert.ok(planLine.includes("Buy groceries"))
})

test("missing data stays unknown in the morning briefing — never reported as missed", () => {
  const briefing = buildBriefing(
    [entry(today, { needs: {} })],
    [],
    { date: today, time: "09:30" },
  )
  assert.ok(texts(briefing).some((text) => text === "Sleep last night isn't logged yet."))
  assert.ok(texts(briefing).some((text) => text === "No meals logged yet today."))
  assert.ok(!texts(briefing).join(" ").match(/missed/i))
  assert.ok(texts(briefing).some((text) => text === "Nothing planned for today yet."))
})

test("the evening briefing counts today's meals, plan progress, and tomorrow's plan", () => {
  const briefing = buildBriefing(
    [entry(today, {
      needs: { sleep: "needs-help" },
      meals: [
        { id: "m1", kind: "breakfast" },
        { id: "m2", kind: "lunch" },
      ],
    })],
    [
      item(today, { title: "Morning walk", done: true }),
      item(today, { title: "Pharmacy pickup", done: false }),
      item(tomorrow, { title: "Work shift", time: "09:00", kind: "appointment" }),
    ],
    { date: today, time: "19:45" },
  )
  assert.equal(briefing.kind, "evening")
  assert.equal(briefing.heading, "Evening briefing")
  assert.ok(texts(briefing).some((text) => text.includes("Meals logged today: Breakfast, Lunch (2)")))
  assert.ok(texts(briefing).some((text) => text.includes("Plan today: 1 of 2 items done.")))
  assert.ok(texts(briefing).some((text) => text.includes("Tomorrow: Work shift at 09:00")))
  assert.ok(texts(briefing).some((text) => text.includes("Marked as needing help today: Sleep.")))
})

test("the midday briefing recaps today so far without tomorrow's plan", () => {
  const briefing = buildBriefing(
    [entry(today, { meals: [{ id: "m1", kind: "breakfast" }] })],
    [item(today, { title: "Laundry", done: false })],
    { date: today, time: "13:00" },
  )
  assert.equal(briefing.kind, "midday")
  assert.equal(briefing.heading, "Today so far")
  assert.ok(texts(briefing).some((text) => text.includes("Meals logged today: Breakfast (1)")))
  assert.ok(!texts(briefing).some((text) => text.startsWith("Tomorrow:")))
})

test("food marked as needing help points at the resource section, and the briefing is empty with nothing logged", () => {
  const withFood = buildBriefing(
    [entry(today, { needs: { food: "needs-help" } })],
    [],
    { date: today, time: "08:00" },
  )
  assert.ok(texts(withFood).some((text) => text.includes("Food is marked as needing help")))
  const empty = buildBriefing([], [], { date: today, time: "08:00" })
  assert.equal(empty.empty, true)
  assert.ok(texts(empty).some((text) => text.includes("Nothing logged or planned yet")))
})

test("the stability page renders the briefing section with its honesty line", async () => {
  const source = await readFile(new URL("../app/stability/page.tsx", import.meta.url), "utf8")
  assert.match(source, /data-testid="guardian-briefing"/)
  assert.match(source, /buildBriefing\(state\.entries, state\.plan/)
  assert.match(source, /nothing here is a prediction/i)
})
