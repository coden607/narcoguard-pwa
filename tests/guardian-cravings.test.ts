import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { cravingSummary, cravingSupport } from "../lib/guardian-cravings"
import type { CheckIn, PlanItem } from "../lib/guardian-stability"

const entry = (date: string, craving?: CheckIn["craving"]): CheckIn => ({ date, needs: {}, ...(craving ? { craving } : {}) })
const item = (date: string, patch: Partial<PlanItem> = {}): PlanItem => ({ id: `id-${date}-${patch.title ?? "item"}`, date, title: "Task", done: false, ...patch })

const today = new Date().toISOString().slice(0, 10)
const daysAgo = (n: number): string => {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

test("the craving summary counts strong days out of answered days in the last 7", () => {
  const entries = [
    entry(daysAgo(9), "strong"), // outside the window
    entry(daysAgo(6), "strong"),
    entry(daysAgo(5), "some"),
    entry(daysAgo(4)), // unanswered — does not count
    entry(daysAgo(2), "strong"),
    entry(today, "some"),
  ]
  const summary = cravingSummary(entries, { date: today })
  assert.equal(summary.checkedDays, 4)
  assert.equal(summary.strongDays, 2)
  assert.equal(summary.lastCraving, "some")
  assert.equal(summary.lastDate, today)
})

test("an empty craving history reports zero days, not a guess", () => {
  const summary = cravingSummary([entry(daysAgo(1)), entry(today)], { date: today })
  assert.equal(summary.checkedDays, 0)
  assert.equal(summary.strongDays, 0)
  assert.equal(summary.lastCraving, undefined)
})

test("support is offered only on a strong-craving day, from the person's own plan and contact", () => {
  const plan = [item(today, { title: "Walk the dog", time: "18:00" }), item(today, { title: "Already done", done: true })]
  const help = cravingSupport(entry(today, "strong"), plan, "+1 607 555 0100", { date: today })
  assert.ok(help)
  assert.equal(help.headline, "You marked a strong craving today.")
  assert.equal(help.planItem?.title, "Walk the dog")
  assert.equal(help.supportPhone, "+1 607 555 0100")

  assert.equal(cravingSupport(entry(today, "some"), plan, "+1 607 555 0100", { date: today }), null)
  assert.equal(cravingSupport(undefined, plan, "+1 607 555 0100", { date: today }), null)
  const noPlan = cravingSupport(entry(today, "strong"), [], "", { date: today })
  assert.ok(noPlan)
  assert.equal(noPlan.planItem, undefined)
  assert.equal(noPlan.supportPhone, undefined)
})

test("the stability page renders the craving check-ins section", async () => {
  const source = await readFile(new URL("../app/stability/page.tsx", import.meta.url), "utf8")
  assert.match(source, /data-testid="guardian-cravings"/)
  assert.match(source, /cravingSummary\(state\.entries/)
  assert.match(source, /not medical advice/i)
})
