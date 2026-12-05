import type { CheckIn } from "@/lib/guardian-stability"

/**
 * Craving-day patterns (25-09). On days the person logged a craving, what
 * else did they log — compared with days they logged no craving? Descriptive
 * counts with denominators only, from the person's own log over the last
 * 4 weeks. Days with no craving answer are excluded: unanswered means
 * unknown, never "no". This describes what was logged; it never claims one
 * thing caused the other, and there is no percentage chance of anything.
 * Nothing leaves the browser.
 */

export interface FactorComparison {
  /** "Breakfast logged", "Showered", "Worked", "Slept under 6 hours". */
  label: string
  cravingYes: number
  cravingAnswered: number
  plainYes: number
  plainAnswered: number
}

export interface CravingDayPatterns {
  cravingDays: number
  plainDays: number
  factors: FactorComparison[]
}

const MIN_GROUP_DAYS = 3
const MIN_FACTOR_ANSWERED = 2

export function cravingDayPatterns(entries: CheckIn[], windowDays = 28): CravingDayPatterns | null {
  const cutoff = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const unique = [...new Map(entries.map((entry) => [entry.date, entry])).values()]
  const recent = unique.filter((entry) => entry.date >= cutoff)
  const craving = recent.filter((entry) => entry.craving === "some" || entry.craving === "strong")
  const plain = recent.filter((entry) => entry.craving === "none")
  if (craving.length < MIN_GROUP_DAYS || plain.length < MIN_GROUP_DAYS) return null

  const count = (
    group: CheckIn[],
    matches: (entry: CheckIn) => boolean | undefined,
  ): { yes: number; answered: number } => {
    let yes = 0
    let answered = 0
    for (const entry of group) {
      const value = matches(entry)
      if (typeof value !== "boolean") continue
      answered++
      if (value) yes++
    }
    return { yes, answered }
  }

  const factors: FactorComparison[] = []
  const defs: { label: string; matches: (entry: CheckIn) => boolean | undefined }[] = [
    {
      label: "Breakfast logged",
      matches: (entry) => (Array.isArray(entry.meals) ? entry.meals.some((meal) => meal.kind === "breakfast") : undefined),
    },
    {
      label: "Showered",
      matches: (entry) => entry.showered,
    },
    {
      label: "Worked",
      matches: (entry) => entry.worked,
    },
    {
      label: "Slept under 6 hours",
      matches: (entry) => (typeof entry.sleepHours === "number" ? entry.sleepHours < 6 : undefined),
    },
  ]
  for (const { label, matches } of defs) {
    const cravingCounts = count(craving, matches)
    const plainCounts = count(plain, matches)
    if (cravingCounts.answered < MIN_FACTOR_ANSWERED || plainCounts.answered < MIN_FACTOR_ANSWERED) continue
    factors.push({ label, cravingYes: cravingCounts.yes, cravingAnswered: cravingCounts.answered, plainYes: plainCounts.yes, plainAnswered: plainCounts.answered })
  }
  if (factors.length === 0) return null
  return { cravingDays: craving.length, plainDays: plain.length, factors }
}
