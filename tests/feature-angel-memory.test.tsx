import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { renderToStaticMarkup } from "react-dom/server"
import React from "react"
import { addAngelMemoryFact, clearAngelMemory, memoryFactsToContext, readAngelMemory, removeAngelMemoryFact, updateAngelMemoryFact } from "../lib/angel-memory"
import { buildAngelLocalContext } from "../lib/angel-context"
import AngelMemoryPage from "../app/memory/page"

const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) }
}

const emptyDaily = { schedule: [], routines: [], journal: [], wins: [], modules: {} } as never
const emptySupport = { topGoal: "", constraints: [], transport: { primary: "", backup: "", fallback: "" } } as never
const emptyResources = { maxDistanceMiles: null, preferFreeFood: false } as never

test("memory is off by default: nothing stored, nothing sent", () => {
  const store = memory()
  assert.deepEqual(readAngelMemory(store), [])
  assert.deepEqual(memoryFactsToContext([]), {})
  const context = buildAngelLocalContext(emptyDaily, emptySupport, emptyResources, "2026-12-05", [])
  assert.deepEqual(context, {})
})

test("a fact is added only when the person approves it, and duplicates are ignored", () => {
  const store = memory()
  const first = addAngelMemoryFact(store, "  I work nights  ", "constraint", () => "2026-12-05T00:00:00Z", () => "id-1")
  assert.equal(first.added, true)
  assert.equal(first.facts[0].text, "I work nights")
  assert.equal(first.facts[0].enabled, true)
  const dup = addAngelMemoryFact(store, "i work NIGHTS", "constraint")
  assert.equal(dup.added, false)
  assert.equal(dup.facts.length, 1)
  const empty = addAngelMemoryFact(store, "   ", "routine")
  assert.equal(empty.added, false)
})

test("only enabled facts reach the chat context, on the existing fields", () => {
  const store = memory()
  addAngelMemoryFact(store, "No stairs", "constraint", () => "2026-12-05T00:00:00Z", () => "id-1")
  addAngelMemoryFact(store, "Bus 7", "transport", () => "2026-12-05T00:00:00Z", () => "id-2")
  addAngelMemoryFact(store, "Walk at 7am", "routine", () => "2026-12-05T00:00:00Z", () => "id-3")
  updateAngelMemoryFact(store, "id-3", { enabled: false })
  const context = buildAngelLocalContext(emptyDaily, emptySupport, emptyResources, "2026-12-05", readAngelMemory(store))
  assert.deepEqual(context.constraints, ["No stairs"])
  assert.deepEqual(context.transport, ["Bus 7"])
  assert.equal(context.routines, undefined)
})

test("a remembered fact never overrides the person's own planner entries", () => {
  const store = memory()
  addAngelMemoryFact(store, "Bus 7", "transport", () => "2026-12-05T00:00:00Z", () => "id-1")
  const support = { topGoal: "", constraints: [], transport: { primary: "Bus 7", backup: "", fallback: "" } } as never
  const context = buildAngelLocalContext(emptyDaily, support, emptyResources, "2026-12-05", readAngelMemory(store))
  assert.deepEqual(context.transport, ["Bus 7"])
})

test("forgetting one fact or everything removes it from storage", () => {
  const store = memory()
  addAngelMemoryFact(store, "A", "constraint", () => "2026-12-05T00:00:00Z", () => "id-1")
  addAngelMemoryFact(store, "B", "routine", () => "2026-12-05T00:00:00Z", () => "id-2")
  assert.equal(removeAngelMemoryFact(store, "id-1").length, 1)
  clearAngelMemory(store)
  assert.deepEqual(readAngelMemory(store), [])
})

test("the memory page is honest when empty and names the controls", async () => {
  const html = renderToStaticMarkup(<AngelMemoryPage />)
  assert.match(html, /What Angel remembers/)
  assert.match(html, /doesn(?:'|&#x27;)t remember anything yet/)
  assert.match(html, /kept on this phone only/i)
  assert.match(html, /guessed from silence/i)
  const source = await readFile(new URL("../app/memory/page.tsx", import.meta.url), "utf8")
  assert.match(source, /Forget everything/)
  assert.match(source, /Forget this/)
})
