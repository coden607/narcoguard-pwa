import type { CheckIn } from "@/lib/guardian-stability"

/**
 * "What happened last time" chained-consequence cards (25-06). Find the
 * most recent past day with an observable situation — a skipped breakfast,
 * a strong craving, feeling isolated, low mood, short sleep, or a marked
 * return to use — and report, in plain words, what the next check-in after
 * that day actually logged. Descriptive only: "the next day you logged…",
 * never "because of…" and never a probability. When fewer than two
 * answered check-ins exist, there is no chain to show and the card says
 * so. Nothing leaves the browser.
 */

export interface LastTimeChain {
  triggerLabel: string
  triggerDate: string
  nextDate: string
  nextLines: string[]
}

const TRIGGERS: { label: string; matches: (entry: CheckIn) => boolean }[] = [
  { label: "a day you skipped breakfast", matches: (entry) => Array.isArray(entry.meals) && entry.meals.length > 0 && !entry.meals.some((meal) => meal.kind === "breakfast") },
  { label: "a day you marked a strong craving", matches: (entry) => entry.craving === "strong" },
  { label: "a day you felt isolated", matches: (entry) => entry.isolated === true },
  { label: "a day your mood was low", matches: (entry) => entry.mood === "low" },
  { label: "a night you slept under 6 hours", matches: (entry) => typeof entry.sleepHours === "number" && entry.sleepHours < 6 },
  { label: "a day you marked a return to use", matches: (entry) => entry.returnToUse === true },
]

function describeNext(entry: CheckIn): string[] {
  const lines: string[] = []
  if (entry.mood) lines.push(`mood was ${entry.mood}`)
  if (entry.craving) lines.push(`craving was ${entry.craving}`)
  if (typeof entry.sleepHours === "number") lines.push(`slept ${entry.sleepHours} hours`)
  if (entry.isolated === true) lines.push("felt isolated")
  if (entry.isolated === false) lines.push("felt connected")
  if (entry.returnToUse === true) lines.push("marked a return to use")
  if (Array.isArray(entry.meals) && entry.meals.length > 0) {
    lines.push(`logged ${entry.meals.map((meal) => meal.kind).join(", ")}`)
  }
  return lines
}

/** The most recent trigger day before today, with what the next check-in after it logged. Null when there is no chain to show. */
export function lastTimeChain(entries: CheckIn[], { date }: { date: string }): LastTimeChain | null {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : 1))
  const past = sorted.filter((entry) => entry.date < date)
  for (let i = past.length - 1; i >= 0; i--) {
    const trigger = past[i]
    const triggerDef = TRIGGERS.find((candidate) => candidate.matches(trigger))
    if (!triggerDef) continue
    const next = sorted.find((entry) => entry.date > trigger.date)
    if (!next) continue
    const nextLines = describeNext(next)
    if (nextLines.length === 0) continue
    return { triggerLabel: triggerDef.label, triggerDate: trigger.date, nextDate: next.date, nextLines }
  }
  return null
}
