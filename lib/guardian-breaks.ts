import type { PlanItem } from "@/lib/guardian-stability"

/**
 * Break-time awareness (25-03). Watches the person's own plan and names the
 * gap before the next timed item: how long until it, and what could fit in
 * that time. Times come only from the plan the person wrote. NarcoGuard does
 * not know travel times or how long anything takes — the "what fits" list is
 * suggestions, never a promise. Nothing here is a prediction or a diagnosis.
 */

export interface BreakWindow {
  nextItem: PlanItem
  minutesUntil: number
  isBreak: boolean
  fits: string[]
}

const BREAK_TITLE = /break|lunch|meal|rest|pause/i

export function isBreakItem(item: PlanItem): boolean {
  return BREAK_TITLE.test(item.title)
}

/** Minutes from one "HH:MM" time to a later one on the same day; never negative. */
export function minutesBetween(from: string, to: string): number {
  const toMinutes = (value: string): number => {
    const [hours, minutes] = value.split(":").map(Number)
    return hours * 60 + minutes
  }
  return Math.max(0, toMinutes(to) - toMinutes(from))
}

/** The next undone timed plan item today, at or after now. */
export function nextTimedItem(
  plan: PlanItem[],
  now: { date: string; time: string },
): PlanItem | null {
  const upcoming = plan
    .filter((item) => !item.done && item.date === now.date && typeof item.time === "string" && item.time >= now.time)
    .sort((a, b) => (a.time as string).localeCompare(b.time as string))
  return upcoming[0] ?? null
}

function fitsFor(minutesUntil: number): string[] {
  if (minutesUntil >= 45) return ["a sit-down meal", "a rest", "an errand nearby"]
  if (minutesUntil >= 20) return ["a quick bite", "a short rest", "a check-in"]
  return ["a short pause", "a drink of water"]
}

/** The break window before the next timed item today, or null when there is none. */
export function breakWindow(
  plan: PlanItem[],
  now: { date: string; time: string },
): BreakWindow | null {
  const nextItem = nextTimedItem(plan, now)
  if (!nextItem?.time) return null
  const minutesUntil = minutesBetween(now.time, nextItem.time)
  return {
    nextItem,
    minutesUntil,
    isBreak: isBreakItem(nextItem),
    fits: fitsFor(minutesUntil),
  }
}
