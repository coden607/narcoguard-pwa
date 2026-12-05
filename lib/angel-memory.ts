/**
 * Angel memory profile (#240): facts the person explicitly asks Angel to remember,
 * kept on this phone only. Opt-in and off by default — with no facts stored, Angel
 * remembers nothing. Each fact is approved by the person, one at a time; nothing is
 * ever inferred from silence, and only facts switched on are sent with a chat.
 * Facts map onto the existing local-context fields (constraints, routines, transport),
 * so the chat schema never changes.
 */

export type AngelMemoryKind = "constraint" | "routine" | "transport"

export const ANGEL_MEMORY_KINDS: AngelMemoryKind[] = ["constraint", "routine", "transport"]

export const ANGEL_MEMORY_KIND_LABELS: Record<AngelMemoryKind, string> = {
  constraint: "Something to work around",
  routine: "A routine",
  transport: "How I get around",
}

export interface AngelMemoryFact {
  id: string
  text: string
  kind: AngelMemoryKind
  enabled: boolean
  createdAt: string
}

export const ANGEL_MEMORY_KEY = "narcoguard.angelMemory.v1"
export const ANGEL_MEMORY_MAX_FACTS = 20
export const ANGEL_MEMORY_MAX_TEXT = 200

export type AngelMemoryStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">

function isFact(value: unknown): value is AngelMemoryFact {
  if (!value || typeof value !== "object") return false
  const fact = value as Record<string, unknown>
  return typeof fact.id === "string" && typeof fact.text === "string"
    && (fact.kind === "constraint" || fact.kind === "routine" || fact.kind === "transport")
    && typeof fact.enabled === "boolean" && typeof fact.createdAt === "string"
}

export function readAngelMemory(storage: AngelMemoryStorage): AngelMemoryFact[] {
  try {
    const raw = storage.getItem(ANGEL_MEMORY_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isFact).slice(0, ANGEL_MEMORY_MAX_FACTS)
  } catch {
    return []
  }
}

export function saveAngelMemory(storage: AngelMemoryStorage, facts: AngelMemoryFact[]): void {
  storage.setItem(ANGEL_MEMORY_KEY, JSON.stringify(facts.slice(0, ANGEL_MEMORY_MAX_FACTS)))
}

export function clearAngelMemory(storage: AngelMemoryStorage): void {
  storage.removeItem(ANGEL_MEMORY_KEY)
}

/** Adds a fact the person approved. Returns the updated list and whether it was new. */
export function addAngelMemoryFact(
  storage: AngelMemoryStorage,
  text: string,
  kind: AngelMemoryKind,
  now: () => string = () => new Date().toISOString(),
  makeId: () => string = () => crypto.randomUUID(),
): { facts: AngelMemoryFact[]; added: boolean } {
  const clean = text.trim().slice(0, ANGEL_MEMORY_MAX_TEXT)
  const facts = readAngelMemory(storage)
  if (!clean) return { facts, added: false }
  if (facts.some((fact) => fact.kind === kind && fact.text.toLowerCase() === clean.toLowerCase())) {
    return { facts, added: false }
  }
  const next = [...facts, { id: makeId(), text: clean, kind, enabled: true, createdAt: now() }]
    .slice(0, ANGEL_MEMORY_MAX_FACTS)
  saveAngelMemory(storage, next)
  return { facts: next, added: true }
}

export function updateAngelMemoryFact(
  storage: AngelMemoryStorage,
  id: string,
  patch: Partial<Pick<AngelMemoryFact, "text" | "kind" | "enabled">>,
): AngelMemoryFact[] {
  const facts = readAngelMemory(storage).map((fact) => {
    if (fact.id !== id) return fact
    const text = patch.text !== undefined ? patch.text.trim().slice(0, ANGEL_MEMORY_MAX_TEXT) : fact.text
    return { ...fact, ...(patch.kind ? { kind: patch.kind } : {}), ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}), text: text || fact.text }
  })
  saveAngelMemory(storage, facts)
  return facts
}

export function removeAngelMemoryFact(storage: AngelMemoryStorage, id: string): AngelMemoryFact[] {
  const facts = readAngelMemory(storage).filter((fact) => fact.id !== id)
  saveAngelMemory(storage, facts)
  return facts
}

/** Enabled facts only, grouped onto the existing local-context fields. */
export function memoryFactsToContext(facts: AngelMemoryFact[]): { constraints?: string[]; routines?: string[]; transport?: string[] } {
  const enabled = facts.filter((fact) => fact.enabled)
  const constraints = enabled.filter((fact) => fact.kind === "constraint").map((fact) => fact.text)
  const routines = enabled.filter((fact) => fact.kind === "routine").map((fact) => fact.text)
  const transport = enabled.filter((fact) => fact.kind === "transport").map((fact) => fact.text)
  return {
    ...(constraints.length ? { constraints } : {}),
    ...(routines.length ? { routines } : {}),
    ...(transport.length ? { transport } : {}),
  }
}
