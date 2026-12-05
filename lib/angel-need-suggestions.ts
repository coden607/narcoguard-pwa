// One-tap Angel suggestions built from what the person already recorded in the Guardian
// planner. Pure: the caller supplies the Guardian state, today's check-in and the reference
// time. A suggestion is only ever a message the person can choose to send — tapping it sends
// a normal chat message, and Angel's existing find_resources tool does the search. Nothing
// is sent on its own, nothing is inferred beyond recorded or proactively cued needs, and the
// emergency kind is never suggested.

import type { CheckIn, GuardianState, Need } from "./guardian-stability"
import { resourceKindsForNeeds } from "./maslow-resources"
import { needsNowFor } from "./needs-now"
import { timeOfDayFor } from "./time-aware-needs"

export interface AngelNeedSuggestion {
  need: Need
  /** The exact message sent if the person taps the chip. */
  message: string
}

const MESSAGE_FOR_NEED: Record<Need, (timeOfDay: ReturnType<typeof timeOfDayFor>) => string> = {
  food: (timeOfDay) =>
    timeOfDay === "morning"
      ? "Find breakfast near me"
      : timeOfDay === "midday"
        ? "Find lunch near me"
        : timeOfDay === "evening"
          ? "Find dinner near me"
          : "Find food near me",
  water: () => "Find drinking water near me",
  sleep: (timeOfDay) =>
    timeOfDay === "evening" || timeOfDay === "night" ? "I need a place to sleep tonight" : "Find a place to sleep near me",
  hygiene: () => "Find a shower near me",
  laundry: () => "Find laundry near me",
  safePlace: (timeOfDay) =>
    timeOfDay === "evening" || timeOfDay === "night" ? "I need a safe place to stay tonight" : "Find a safe place near me",
  connection: () => "I want someone to talk to",
  treatment: () => "I need treatment support",
}

/** At most three suggestions, time-boosted needs first, then Maslow order. */
export function angelNeedSuggestions(state: GuardianState, today: CheckIn, now: Date): AngelNeedSuggestion[] {
  const plan = needsNowFor(state, today, now)
  if (plan.needs.length === 0) return []
  const timeOfDay = timeOfDayFor(now)
  const boosted = new Set(plan.boosts.flatMap((boost) => boost.kinds))
  const ordered = resourceKindsForNeeds(plan.needs)
  const byBoost = (need: Need) => {
    const kinds = resourceKindsForNeeds([need])
    return kinds.some((kind) => boosted.has(kind)) ? 0 : 1
  }
  const byMaslow = (need: Need) => {
    const kinds = resourceKindsForNeeds([need])
    return Math.min(...kinds.map((kind) => ordered.indexOf(kind)))
  }
  return [...plan.needs]
    .sort((a, b) => byBoost(a) - byBoost(b) || byMaslow(a) - byMaslow(b))
    .slice(0, 3)
    .map((need) => ({ need, message: MESSAGE_FOR_NEED[need](timeOfDay) }))
}
