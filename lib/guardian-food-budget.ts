import { resourcesForNeed, type ResourceLink } from "@/lib/guardian-resources"

/**
 * Budget-aware food suggestions (25-04). The person sets a food budget for
 * today; the section states it plainly and puts the free food options first.
 * Directory listings carry no prices, so no option is ever claimed to cost a
 * particular amount — buying food means checking prices first. Spent-tracking
 * (what is left after spending) arrives with the daily pattern log's money
 * field; until then the budget is a plan, not a balance. Nothing here is a
 * prediction or a diagnosis, and nothing leaves the browser.
 */

export const MAX_FOOD_BUDGET_CENTS = 100000

export function foodBudgetLabel(foodBudgetCents?: number): string {
  if (foodBudgetCents === undefined) return "No food budget set yet."
  if (foodBudgetCents <= 0) return "Your food budget today is $0 — the free options below cost nothing."
  return `Your food budget today is $${Math.round(foodBudgetCents / 100)}. Free options cost nothing; check prices before buying.`
}

export interface BudgetFoodOption extends ResourceLink { free: boolean }

/** Food directory options with a free marker, free options first — they fit any budget, including $0. */
export function budgetFoodOptions(postalCode: string): BudgetFoodOption[] {
  const isFree = (title: string): boolean =>
    title.includes("Feeding America") || title.includes("211")
  return resourcesForNeed("food", postalCode)
    .map((link) => ({ ...link, free: isFree(link.title) }))
    .sort((a, b) => Number(b.free) - Number(a.free))
}

/** Walking pace for estimating a round trip from a listing's distance: about 20 minutes a mile each way. */
export const WALK_MINUTES_PER_MILE_EACH_WAY = 20
