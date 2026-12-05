import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { lastTimeChain } from "../lib/guardian-last-time"
import type { CheckIn } from "../lib/guardian-stability"

const entry = (date: string, patch: Partial<CheckIn> = {}): CheckIn => ({ date, needs: {}, ...patch })
const meal = (kind: "breakfast" | "lunch" | "dinner") => ({ id: `m-${kind}`, kind })

const today = new Date().toISOString().slice(0, 10)
const daysAgo = (n: number): string => {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

test("a skipped breakfast chains to what the next check-in logged", () => {
  const chain = lastTimeChain([
    entry(daysAgo(4), { meals: [meal("lunch"), meal("dinner")] }),
    entry(daysAgo(3), { mood: "okay", craving: "some", sleepHours: 7, meals: [meal("breakfast"), meal("lunch")] }),
    entry(daysAgo(1), { mood: "good" }),
  ], { date: today })
  assert.ok(chain)
  assert.equal(chain.triggerDate, daysAgo(4))
  assert.equal(chain.triggerLabel, "a day you skipped breakfast")
  assert.equal(chain.nextDate, daysAgo(3))
  assert.deepEqual(chain.nextLines, ["mood was okay", "craving was some", "slept 7 hours", "logged breakfast, lunch"])
})

test("the most recent trigger day wins, and a trigger with no next entry is skipped", () => {
  const chain = lastTimeChain([
    entry(daysAgo(5), { craving: "strong" }),
    entry(daysAgo(4), { mood: "good" }),
    entry(daysAgo(1), { isolated: true }),
  ], { date: today })
  // The isolated day yesterday has no check-in after it, so the older strong-craving chain is shown.
  assert.ok(chain)
  assert.equal(chain.triggerLabel, "a day you marked a strong craving")
  assert.equal(chain.nextDate, daysAgo(4))
  assert.deepEqual(chain.nextLines, ["mood was good"])
})

test("unanswered days are not triggers and thin history shows nothing", () => {
  assert.equal(lastTimeChain([entry(daysAgo(2)), entry(daysAgo(1))], { date: today }), null)
  assert.equal(lastTimeChain([entry(daysAgo(1), { craving: "strong" })], { date: today }), null)
  assert.equal(lastTimeChain([], { date: today }), null)
})

test("the stability page renders the last-time card with its honesty line", async () => {
  const source = await readFile(new URL("../app/stability/page.tsx", import.meta.url), "utf8")
  assert.match(source, /data-testid="guardian-last-time"/)
  assert.match(source, /lastTimeChain\(state\.entries/)
  assert.match(source, /Not enough history yet/)
  assert.match(source, /doesn.t prove one thing caused the other/i)
})
