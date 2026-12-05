import type { CheckIn, PlanItem } from "@/lib/guardian-stability"

/**
 * Streaks (25-07). Plain counts of consecutive days, read from the person's
 * own log: days checked in, days breakfast was logged, days a plan item was
 * completed. A streak counts back from today — or from yesterday when today
 * has no entry yet — and stops at the first day that doesn't match. Counts
 * only, no judgment: a zero is "no streak yet", never a failure, and there
 * is no percentage, probability, or diagnosis. Nothing leaves the browser.
 */

export interface Streaks {
  checkInDays: number
  breakfastDays: number
  planDoneDays: number
}

function dayBefore(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

/** Consecutive days ending at today (or yesterday when today has no entry yet) where `matches` holds. */
export function streakDays(entries: CheckIn[], { date, matches }: { date: string; matches: (entry: CheckIn) => boolean }): number {
  const byDate = new Map(entries.map((entry) => [entry.date, entry]))
  let day = date
  if (!byDate.has(day)) day = dayBefore(day)
  let count = 0
  while (true) {
    const entry = byDate.get(day)
    if (!entry || !matches(entry)) return count
    count++
    day = dayBefore(day)
  }
}

export function streaks(entries: CheckIn[], plan: PlanItem[], { date }: { date: string }): Streaks {
  const doneByDate = new Set(plan.filter((item) => item.done).map((item) => item.date))
  return {
    checkInDays: streakDays(entries, { date, matches: () => true }),
    breakfastDays: streakDays(entries, {
      date,
      matches: (entry) => Array.isArray(entry.meals) && entry.meals.some((meal) => meal.kind === "breakfast"),
    }),
    planDoneDays: streakDays(entries, {
      date,
      matches: (entry) => doneByDate.has(entry.date),
    }),
  }
}
