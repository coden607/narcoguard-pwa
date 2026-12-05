import type { CheckIn, Need, PlanItem } from "@/lib/guardian-stability"
import { MEAL_LABELS } from "@/lib/meal-log"

/**
 * Morning/evening briefing (25-02). A descriptive recap built only from what the
 * person logged in the Guardian planner and what they put in their plan. Every
 * line says where it came from. Unanswered means unknown — a missing log is never
 * reported as a missed meal, a missed shower, or a missed anything. Nothing here
 * is a prediction, a probability, or a diagnosis.
 */

export type BriefingKind = "morning" | "midday" | "evening"
export interface BriefingLine { text: string; source: string }
export interface Briefing { kind: BriefingKind; heading: string; lines: BriefingLine[]; empty: boolean }

const NEED_LABELS: Record<Need, string> = {
  food: "Food", water: "Water", sleep: "Sleep", hygiene: "Shower / hygiene",
  laundry: "Laundry", safePlace: "Safe place", connection: "Connection", treatment: "Treatment support",
}

const HEADINGS: Record<BriefingKind, string> = {
  morning: "Morning briefing",
  midday: "Today so far",
  evening: "Evening briefing",
}

export function briefingKind(time: string): BriefingKind {
  if (time < "12:00") return "morning"
  if (time < "17:00") return "midday"
  return "evening"
}

/** Shift a YYYY-MM-DD date by whole days (UTC date math, safe for date-only values). */
export function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  return shifted.toISOString().slice(0, 10)
}

const planLabel = (item: PlanItem): string =>
  item.time ? `${item.title} at ${item.time}` : item.title

const byTime = (a: PlanItem, b: PlanItem): number =>
  (a.time ?? "99:99").localeCompare(b.time ?? "99:99")

export function buildBriefing(
  entries: CheckIn[],
  plan: PlanItem[],
  now: { date: string; time: string },
): Briefing {
  const kind = briefingKind(now.time)
  const lines: BriefingLine[] = []
  const today = entries.find((entry) => entry.date === now.date)
  const yesterday = entries.find((entry) => entry.date === shiftDate(now.date, -1))
  const tomorrowDate = shiftDate(now.date, 1)
  const todayPlan = plan.filter((item) => item.date === now.date).sort(byTime)
  const tomorrowPlan = plan.filter((item) => item.date === tomorrowDate).sort(byTime)
  const needsHelp = (Object.keys(today?.needs ?? {}) as Need[]).filter(
    (need) => today?.needs[need] === "needs-help",
  )
  const mealsToday = today?.meals ?? []

  if (entries.length === 0 && plan.length === 0) {
    return {
      kind,
      heading: HEADINGS[kind],
      lines: [{
        text: "Nothing logged or planned yet. Once you add a check-in or a plan item, this briefing will repeat it back here each morning and evening.",
        source: "Your planner",
      }],
      empty: true,
    }
  }

  if (kind === "morning") {
    lines.push(
      typeof yesterday?.sleepHours === "number"
        ? { text: `You logged about ${yesterday.sleepHours} hours of sleep last night.`, source: "Yesterday's check-in" }
        : { text: "Sleep last night isn't logged yet.", source: "Yesterday's check-in" },
    )
    const yesterdayNotes = [
      yesterday?.mood ? `mood ${yesterday.mood}` : null,
      yesterday?.craving ? `craving ${yesterday.craving}` : null,
    ].filter((note): note is string => note !== null)
    if (yesterdayNotes.length > 0) {
      lines.push({ text: `Yesterday you logged ${yesterdayNotes.join(", ")}.`, source: "Yesterday's check-in" })
    }
    lines.push(
      todayPlan.length > 0
        ? { text: `Today: ${todayPlan.slice(0, 3).map(planLabel).join("; ")}${todayPlan.length > 3 ? `; and ${todayPlan.length - 3} more.` : "."}`, source: "Your plan" }
        : { text: "Nothing planned for today yet.", source: "Your plan" },
    )
  }

  if (kind === "midday" || kind === "evening") {
    const done = todayPlan.filter((item) => item.done).length
    lines.push(
      mealsToday.length > 0
        ? { text: `Meals logged today: ${mealsToday.map((meal) => MEAL_LABELS[meal.kind]).join(", ")} (${mealsToday.length}).`, source: "Today's check-in" }
        : { text: "No meals logged today.", source: "Today's check-in" },
    )
    lines.push(
      todayPlan.length > 0
        ? { text: `Plan today: ${done} of ${todayPlan.length} item${todayPlan.length === 1 ? "" : "s"} done.`, source: "Your plan" }
        : { text: "Nothing planned for today.", source: "Your plan" },
    )
  }

  if (kind === "evening") {
    lines.push(
      tomorrowPlan.length > 0
        ? { text: `Tomorrow: ${tomorrowPlan.slice(0, 3).map(planLabel).join("; ")}${tomorrowPlan.length > 3 ? `; and ${tomorrowPlan.length - 3} more.` : "."}`, source: "Your plan" }
        : { text: "Nothing planned for tomorrow yet.", source: "Your plan" },
    )
  }

  if (needsHelp.length > 0) {
    lines.push({
      text: `Marked as needing help today: ${needsHelp.map((need) => NEED_LABELS[need]).join(", ")}.`,
      source: "Today's check-in",
    })
  }
  if (kind === "morning" && mealsToday.length === 0) {
    lines.push({ text: "No meals logged yet today.", source: "Today's check-in" })
  }
  if (today?.needs.food === "needs-help") {
    lines.push({
      text: "Food is marked as needing help — the resource section below can help find a meal.",
      source: "Today's check-in",
    })
  }

  return { kind, heading: HEADINGS[kind], lines, empty: false }
}
