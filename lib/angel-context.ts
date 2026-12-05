import type { DailyLifeState } from "./daily-life"
import type { LifeSupportState } from "./life-support"
import type { ResourcePreferences } from "./resource-personalization"
import { memoryFactsToContext, type AngelMemoryFact } from "./angel-memory"

export interface AngelLocalContext {
  topGoal?: string
  constraints?: string[]
  upcoming?: string[]
  routines?: string[]
  transport?: string[]
  resourcePreferences?: string[]
}

export function buildAngelLocalContext(
  daily: DailyLifeState,
  support: LifeSupportState,
  resources: ResourcePreferences,
  nowDate: string,
  memory: AngelMemoryFact[] = [],
): AngelLocalContext {
  const upcoming = daily.schedule
    .filter((item) => !item.done && item.date >= nowDate)
    .sort((a,b)=>(a.date+(a.time??"")).localeCompare(b.date+(b.time??"")))
    .slice(0,5)
    .map((item)=>`${item.date}${item.time ? " "+item.time : ""}: ${item.title}${item.location ? " @ "+item.location : ""}`)

  const routines = daily.routines
    .filter((item)=>item.enabled)
    .slice(0,8)
    .map((item)=>`${item.time ? item.time+" " : ""}${item.title}`)

  const transport = [support.transport.primary, support.transport.backup, support.transport.fallback].filter(Boolean).slice(0,3)
  const resourcePreferences:string[]=[]
  if (resources.maxDistanceMiles !== null) resourcePreferences.push(`Prefer options within ${resources.maxDistanceMiles} miles.`)
  if (resources.preferFreeFood) resourcePreferences.push("Prefer free/community food before paid quick-meal options.")

  // Memory facts the person approved, merged into the same fields (deduped, capped).
  const remembered = memoryFactsToContext(memory)
  const merge = (base: string[], extra?: string[]) => [...new Set([...base, ...(extra ?? [])])]
  const constraints = merge(support.constraints, remembered.constraints).slice(0, 12)
  const mergedRoutines = merge(routines, remembered.routines).slice(0, 8)
  const mergedTransport = merge(transport, remembered.transport).slice(0, 3)

  return {
    ...(support.topGoal ? { topGoal:support.topGoal.slice(0,200) } : {}),
    ...(constraints.length ? { constraints } : {}),
    ...(upcoming.length ? { upcoming } : {}),
    ...(mergedRoutines.length ? { routines: mergedRoutines } : {}),
    ...(mergedTransport.length ? { transport: mergedTransport } : {}),
    ...(resourcePreferences.length ? { resourcePreferences } : {}),
  }
}

export function angelContextHasContent(context: AngelLocalContext) {
  return Boolean(context.topGoal || context.constraints?.length || context.upcoming?.length || context.routines?.length || context.transport?.length || context.resourcePreferences?.length)
}
