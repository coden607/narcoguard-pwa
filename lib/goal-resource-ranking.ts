import type { NearbyResource, ResourceKind } from "./resource-finder"
import { rankResources, resourceKey, type ResourceFeedback, type ResourcePreferences } from "./resource-personalization"

/** User-selected priorities; never infer goals from diagnosis or location. */
export const USER_GOALS = {
  "food-today": ["food", "water", "quick-meal"],
  "safe-place": ["shelter", "community", "library"],
  "recovery-support": ["treatment", "clinic", "pharmacy"],
  "health-care": ["clinic", "pharmacy", "treatment"],
  "find-work": ["jobs", "library", "community"],
  "daily-essentials": ["showers", "laundry", "toilets", "water"],
} as const satisfies Record<string, readonly ResourceKind[]>

export type UserGoal = keyof typeof USER_GOALS

export const GOALS_STORAGE_KEY = "narcoguard_user_goals_v1"
export interface GoalStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}
const goalNames = Object.keys(USER_GOALS) as UserGoal[]
export function validateGoals(value: unknown): UserGoal[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((goal): goal is UserGoal =>
    typeof goal === "string" && goalNames.includes(goal as UserGoal)))].slice(0, 6)
}
export function readGoals(storage: Pick<GoalStorage, "getItem">): UserGoal[] {
  try { return validateGoals(JSON.parse(storage.getItem(GOALS_STORAGE_KEY) ?? "[]")) }
  catch { return [] }
}
export function saveGoals(storage: GoalStorage, goals: readonly UserGoal[]): void {
  const valid = validateGoals(goals)
  if (!valid.length) storage.removeItem(GOALS_STORAGE_KEY)
  else storage.setItem(GOALS_STORAGE_KEY, JSON.stringify(valid))
}
export function rankForGoals(
  resources: readonly NearbyResource[],
  preferences: ResourcePreferences,
  feedback: readonly ResourceFeedback[],
  goals: readonly UserGoal[],
): NearbyResource[] {
  const base = rankResources(resources, preferences, feedback)
  const valid = validateGoals(goals)
  if (!valid.length) return base
  const preferred = new Set<ResourceKind>(valid.flatMap((goal) => [...USER_GOALS[goal]]))
  // Stable ordering preserves distance and user feedback within each priority group.
  const positions = new Map(base.map((resource, i) => [resourceKey(resource), i]))
  return [...base].sort((a, b) =>
    Number(preferred.has(b.kind)) - Number(preferred.has(a.kind)) ||
    (positions.get(resourceKey(a)) ?? 0) - (positions.get(resourceKey(b)) ?? 0))
}
