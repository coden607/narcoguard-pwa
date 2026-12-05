"use client"

import Link from "next/link"
import { useState } from "react"
import { addAngelMemoryFact, ANGEL_MEMORY_KIND_LABELS, ANGEL_MEMORY_KINDS, clearAngelMemory, readAngelMemory, removeAngelMemoryFact, updateAngelMemoryFact, type AngelMemoryFact, type AngelMemoryKind } from "@/lib/angel-memory"
import { browserStorage } from "@/lib/browser-storage"
import { Button } from "@/components/ui/button"

/**
 * What Angel remembers (#240): the facts the person explicitly asked Angel to
 * remember, kept on this phone only. Off by default — with nothing stored, Angel
 * remembers nothing. Each fact is approved by the person; nothing is inferred
 * from silence. Only facts switched on are sent with a chat, as part of the
 * existing local context (constraints, routines, transport). Delete one fact,
 * or forget everything, any time.
 */
export default function AngelMemoryPage() {
  const [facts, setFacts] = useState<AngelMemoryFact[]>(() => readAngelMemory(browserStorage()))
  const [text, setText] = useState("")
  const [kind, setKind] = useState<AngelMemoryKind>("constraint")
  const [note, setNote] = useState("")
  const [confirmForgetAll, setConfirmForgetAll] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState("")

  const save = () => {
    const { facts: next, added } = addAngelMemoryFact(browserStorage(), text, kind)
    setFacts(next)
    setNote(added ? "Saved. Angel will only use it in chats while it is switched on." : "That is already remembered, or the text was empty.")
    if (added) setText("")
  }

  const forgetAll = () => {
    clearAngelMemory(browserStorage())
    setFacts([])
    setConfirmForgetAll(false)
    setNote("Everything Angel remembered is forgotten.")
  }

  return (
    <main className="max-w-2xl mx-auto p-4 sm:p-8 space-y-6">
      <nav>
        <Link href="/angel" className="underline text-primary">← Back to Angel</Link>
      </nav>
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">What Angel remembers</h1>
        <p className="text-muted-foreground">Facts you asked Angel to remember, kept on this phone only. Angel remembers nothing until you save a fact here or tap “Remember this” on one of your messages. Nothing is ever guessed from silence, and only facts switched on below are sent with a chat.</p>
      </header>

      <section className="rounded-lg border p-4 space-y-3" aria-label="Remember something new">
        <h2 className="text-xl font-semibold">Remember something new</h2>
        <label className="block text-sm font-medium">What should Angel remember?
          <input className="mt-1 w-full rounded-md border p-2 bg-background" value={text} maxLength={200} onChange={(event) => setText(event.target.value)} placeholder="e.g. I work nights, so mornings are hard" />
        </label>
        <label className="block text-sm font-medium">What kind of fact is it?
          <select className="mt-1 w-full rounded-md border p-2 bg-background" value={kind} onChange={(event) => setKind(event.target.value as AngelMemoryKind)}>
            {ANGEL_MEMORY_KINDS.map((option) => <option key={option} value={option}>{ANGEL_MEMORY_KIND_LABELS[option]}</option>)}
          </select>
        </label>
        <Button onClick={save} disabled={!text.trim()}>Save to memory</Button>
        {note && <p role="status" className="text-sm">{note}</p>}
      </section>

      <section className="rounded-lg border p-4 space-y-3" aria-label="Remembered facts">
        <h2 className="text-xl font-semibold">Remembered facts ({facts.length})</h2>
        {facts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Angel doesn&apos;t remember anything yet. Save a fact above, or tap “Remember this” under one of your messages in chat.</p>
        ) : (
          <ul className="space-y-3">
            {facts.map((fact) => (
              <li key={fact.id} className="rounded-md border p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={fact.enabled} onChange={(event) => setFacts(updateAngelMemoryFact(browserStorage(), fact.id, { enabled: event.target.checked }))} aria-label={`Use in chats: ${fact.text}`} />
                    <span><strong>{ANGEL_MEMORY_KIND_LABELS[fact.kind]}</strong> — {editingId === fact.id ? null : fact.text}</span>
                  </label>
                </div>
                {editingId === fact.id ? (
                  <div className="flex gap-2">
                    <input className="flex-1 rounded-md border p-2 bg-background text-sm" value={editingText} maxLength={200} onChange={(event) => setEditingText(event.target.value)} aria-label="Edit remembered fact" />
                    <Button size="sm" onClick={() => { setFacts(updateAngelMemoryFact(browserStorage(), fact.id, { text: editingText })); setEditingId(null) }}>Save</Button>
                    <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>Cancel</Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => { setEditingId(fact.id); setEditingText(fact.text) }}>Edit</Button>
                    <Button size="sm" variant="outline" onClick={() => setFacts(removeAngelMemoryFact(browserStorage(), fact.id))}>Forget this</Button>
                  </div>
                )}
                {!fact.enabled && <p className="text-xs text-muted-foreground">Switched off — Angel will not send this with chats.</p>}
              </li>
            ))}
          </ul>
        )}
        {facts.length > 0 && (
          confirmForgetAll ? (
            <div className="flex gap-2 items-center">
              <p className="text-sm font-semibold">Forget everything Angel remembers?</p>
              <Button size="sm" variant="destructive" onClick={forgetAll}>Yes, forget everything</Button>
              <Button size="sm" variant="outline" onClick={() => setConfirmForgetAll(false)}>Cancel</Button>
            </div>
          ) : (
            <Button variant="outline" onClick={() => setConfirmForgetAll(true)}>Forget everything</Button>
          )
        )}
      </section>
    </main>
  )
}
