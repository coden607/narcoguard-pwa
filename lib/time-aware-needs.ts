// Time- and context-aware ordering for the Maslow resource match. Pure functions only:
// the reference time is always injected, so tests can pin it. This only re-orders needs
// the person already recorded (or that proactive cues already surfaced); it never invents
// a need, never hides a need, and never infers an emergency — the emergency kind is not
// part of any need mapping and is never boosted here. "Open now" comes only from parseable
// listed hours; anything else stays unknown, never guessed.

import { MASLOW_LEVELS, NEED_RESOURCE_KINDS } from "./maslow-resources"
import type { Need } from "./guardian-stability"
import { openNowChip } from "./resource-display"
import type { NearbyResource, ResourceKind } from "./resource-finder"

export type TimeOfDay = "morning" | "midday" | "afternoon" | "evening" | "night"

/** Local-hour buckets. Evening starts when shelter matters most; night runs to 6 AM. */
export function timeOfDayFor(now: Date): TimeOfDay {
  const hour = now.getHours()
  if (hour >= 6 && hour < 11) return "morning"
  if (hour >= 11 && hour < 14) return "midday"
  if (hour >= 14 && hour < 17) return "afternoon"
  if (hour >= 17 && hour < 22) return "evening"
  return "night"
}

export interface TimeBoost {
  need: Need
  kinds: readonly ResourceKind[]
  /** Plain-language reason shown next to the boosted need. Never a promise. */
  reason: string
}

export interface TimeSignals {
  /** The person marked a strong craving on today's check-in. */
  cravingStrong?: boolean
  /** The person's own estimate of hours slept last night. */
  sleepHours?: number
}

const MEAL_WINDOWS: { start: number; end: number; label: string }[] = [
  { start: 6 * 60, end: 10 * 60, label: "breakfast time" },
  { start: 11 * 60, end: 14 * 60, label: "lunchtime" },
  { start: 17 * 60, end: 20 * 60, label: "dinnertime" },
]

function mealWindow(now: Date): string | null {
  const minutes = now.getHours() * 60 + now.getMinutes()
  return MEAL_WINDOWS.find((window) => minutes >= window.start && minutes < window.end)?.label ?? null
}

/**
 * Which of the person's recorded needs matter most right now, and why. Maslow order is
 * preserved as the base: boosts only reorder kinds inside a level and pick the pinned
 * "right now" strip. A need with no recorded entry never appears here.
 */
export function timeBoostsForNeeds(
  needs: readonly Need[],
  now: Date,
  signals: TimeSignals = {},
): TimeBoost[] {
  const boosts: TimeBoost[] = []
  const has = (need: Need) => needs.includes(need)
  const timeOfDay = timeOfDayFor(now)
  const meal = mealWindow(now)

  // A strong craving puts treatment and support first, with the crisis line named.
  if (has("treatment") && signals.cravingStrong === true) {
    boosts.push({
      need: "treatment",
      kinds: NEED_RESOURCE_KINDS.treatment,
      reason: "You marked a strong craving today, so treatment and support options are listed first. If you feel unsafe, call or text 988.",
    })
  }

  // Food matters around meal times.
  if (has("food") && meal !== null) {
    boosts.push({
      need: "food",
      kinds: NEED_RESOURCE_KINDS.food,
      reason: `It is ${meal}, so food options are listed first. Hours and availability are listed, not verified — call first.`,
    })
  }

  // Shelter matters most once the day is ending.
  if ((has("sleep") || has("safePlace")) && (timeOfDay === "evening" || timeOfDay === "night")) {
    const need = has("sleep") ? "sleep" : "safePlace"
    boosts.push({
      need,
      kinds: NEED_RESOURCE_KINDS[need],
      reason:
        timeOfDay === "night"
          ? "It is late, so places to sleep are listed first. A listing does not promise a bed — call first."
          : "The day is ending, so places to sleep are listed first. A listing does not promise a bed — call first.",
    })
  }

  // A short night puts rest first in the morning.
  if (has("sleep") && timeOfDay === "morning" && typeof signals.sleepHours === "number" && signals.sleepHours < 5) {
    boosts.push({
      need: "sleep",
      kinds: NEED_RESOURCE_KINDS.sleep,
      reason: "You reported under 5 hours of sleep, so rest options are listed first this morning.",
    })
  }

  // Showers and toilets matter most in the morning.
  if (has("hygiene") && timeOfDay === "morning") {
    boosts.push({
      need: "hygiene",
      kinds: NEED_RESOURCE_KINDS.hygiene,
      reason: "Mornings are when showers and toilets are usually needed most, so they are listed first.",
    })
  }

  return boosts
}

const MASLOW_ORDER = MASLOW_LEVELS.flatMap((level) => level.kinds)
// First level a kind appears in (community and library repeat in the growth level).
const LEVEL_INDEX = new Map<ResourceKind, number>()
MASLOW_LEVELS.forEach((level, index) => {
  for (const kind of level.kinds) if (!LEVEL_INDEX.has(kind)) LEVEL_INDEX.set(kind, index)
})

/**
 * Kinds the person recorded, in Maslow order, with time-boosted kinds moved to the front
 * of their own level. Levels themselves never move: Maslow order is a planning aid, not a
 * ranking of the person.
 */
export function orderKindsByTime(
  kinds: readonly ResourceKind[],
  boosts: readonly TimeBoost[],
): ResourceKind[] {
  const boosted = new Set(boosts.flatMap((boost) => boost.kinds))
  const rank = (kind: ResourceKind) => ({
    level: LEVEL_INDEX.get(kind) ?? MASLOW_LEVELS.length,
    boosted: boosted.has(kind) ? 0 : 1,
    maslow: MASLOW_ORDER.indexOf(kind),
  })
  return [...kinds].sort((a, b) => {
    const ra = rank(a)
    const rb = rank(b)
    return ra.level - rb.level || ra.boosted - rb.boosted || ra.maslow - rb.maslow
  })
}

/**
 * Within one kind, places with parseable listed hours that are open now come first, then
 * places whose hours are unknown, then places listed as closed. Nothing is dropped, and
 * the original distance order is kept inside each group. "Open now" is only ever what the
 * listed hours say — never a promise the place is actually open.
 */
export function sortResourcesByOpenNow(resources: readonly NearbyResource[], now: Date): NearbyResource[] {
  const toneRank = (resource: NearbyResource) => {
    const tone = openNowChip(resource, now).tone
    return tone === "open" ? 0 : tone === "unknown" ? 1 : 2
  }
  return resources
    .map((resource, index) => ({ resource, index }))
    .sort((a, b) => toneRank(a.resource) - toneRank(b.resource) || a.index - b.index)
    .map(({ resource }) => resource)
}
