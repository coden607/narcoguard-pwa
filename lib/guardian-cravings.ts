import type { CheckIn, PlanItem } from "@/lib/guardian-stability"

/**
 * Craving check-ins (25-05). The daily check-in already asks about craving
 * (none / some / strong); this feature reads those answers back to the
 * person as plain counts — "strong on 2 of the 5 days you answered" — and,
 * on a day marked strong, offers the person's own plan and support contact
 * as something to do right now. Descriptive counts with denominators only:
 * no probability of anything, no diagnosis, no medical claim, nothing
 * leaves the browser. "Strong" is a display label for the person's own
 * answer, not a clinical threshold.
 */

export type CravingLevel = "none" | "some" | "strong"

export interface CravingSummary {
  /** Days in the window with a craving answer. */
  checkedDays: number
  /** Of those, days answered "strong". */
  strongDays: number
  lastCraving?: CravingLevel
  lastDate?: string
}

export function cravingSummary(entries: CheckIn[], { days = 7, date }: { days?: number; date: string }): CravingSummary {
  const windowStart = new Date(`${date}T00:00:00Z`)
  windowStart.setUTCDate(windowStart.getUTCDate() - (days - 1))
  const start = windowStart.toISOString().slice(0, 10)
  const answered = entries
    .filter((entry) => entry.date >= start && entry.date <= date && entry.craving)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
  const last = answered[answered.length - 1]
  return {
    checkedDays: answered.length,
    strongDays: answered.filter((entry) => entry.craving === "strong").length,
    lastCraving: last?.craving,
    lastDate: last?.date,
  }
}

export interface CravingSupport {
  headline: string
  /** An undone plan item from today the person can do now, if one exists. */
  planItem?: PlanItem
  /** The support contact's phone, as stored, if one is set. */
  supportPhone?: string
}

/** What to offer on a day the person marked a strong craving. Returns null when today is not strong. */
export function cravingSupport(today: CheckIn | undefined, plan: PlanItem[], supportPhone: string, { date }: { date: string }): CravingSupport | null {
  if (today?.craving !== "strong") return null
  const planItem = plan.find((item) => item.date === date && !item.done)
  return {
    headline: "You marked a strong craving today.",
    planItem,
    supportPhone: supportPhone.trim() ? supportPhone : undefined,
  }
}
