// What the dashboard should surface right now, from what the person already recorded.
// Pure: the caller supplies the Guardian state, today's check-in and the reference time.
// Returns nothing when the planner is off, paused, or has no ZIP — the dashboard stays
// clean instead of guessing. Needs are never invented here: only needs the person marked
// as needing help, plus cues the proactive planner already surfaced on /stability.

import { normalizePostalCode } from "./guardian-resources"
import { NEEDS, type CheckIn, type GuardianState, type Need } from "./guardian-stability"
import { anticipateResourceNeeds } from "./proactive-resource-needs"
import { timeBoostsForNeeds, type TimeBoost } from "./time-aware-needs"

export interface NeedsNow {
  zip: string
  needs: Need[]
  boosts: TimeBoost[]
}

export function needsNowFor(state: GuardianState, today: CheckIn, now: Date): NeedsNow {
  if (!state.enabled || state.paused) return { zip: "", needs: [], boosts: [] }
  const zip = normalizePostalCode(state.postalCode)
  if (!zip) return { zip: "", needs: [], boosts: [] }
  const recorded = NEEDS.filter((need) => today.needs[need] === "needs-help")
  const proactive = anticipateResourceNeeds({
    entries: state.entries,
    today,
    plan: state.plan,
    now: { date: today.date, time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` },
  }).map((cue) => cue.need)
  const needs = [...new Set([...recorded, ...proactive])]
  if (needs.length === 0) return { zip, needs: [], boosts: [] }
  const boosts = timeBoostsForNeeds(needs, now, {
    cravingStrong: today.craving === "strong",
    sleepHours: today.sleepHours,
  })
  return { zip, needs, boosts }
}
