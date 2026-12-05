"use client"

import Link from "next/link"
import { OVERDOSE_STEPS } from "@/components/emergency/overdose-steps"
import { useEmergencyContacts } from "@/lib/emergency-contacts-store"
import { Button } from "@/components/ui/button"

function WriteInLines({ label, lines }: { label: string; lines: number }) {
  return (
    <div>
      <h3 className="font-semibold">{label}</h3>
      <ul className="mt-1 space-y-3">
        {Array.from({ length: lines }, (_, index) => (
          <li key={index} className="border-b border-foreground/40 h-6" aria-label={`${label} line ${index + 1}`} />
        ))}
      </ul>
    </div>
  )
}

/**
 * Printable emergency sheet (#207): one page for the fridge or glovebox with the
 * emergency numbers, the shared overdose steps, the person's confirmed contacts by
 * name, and write-in lines for the details the app never prints on its own —
 * phone numbers, medications, allergies, naloxone kit location, and a crisis plan.
 * Works without an account and offline (the page is in the app-shell cache); the
 * encrypted emergency card is never decrypted for printing. Nothing here promises
 * availability or an outcome; in an emergency, call 911.
 */
export default function EmergencySheetPage() {
  const { state } = useEmergencyContacts()
  const confirmed = state.contacts.filter((contact) => contact.status === "confirmed")
  const today = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })

  return (
    <main className="max-w-2xl mx-auto p-4 sm:p-8 space-y-6">
      <nav className="print:hidden">
        <Link href="/" className="underline text-primary">← NarcoGuard dashboard</Link>
      </nav>
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">My emergency sheet</h1>
        <p className="text-muted-foreground">Keep on the fridge or in the glovebox. Printed {today}.</p>
      </header>

      <section className="rounded-lg border p-4 space-y-2" aria-label="Emergency numbers">
        <h2 className="text-xl font-semibold">Call for help</h2>
        <ul className="space-y-1 text-lg">
          <li><strong>911</strong> — Emergency. Say the person is not breathing or won&apos;t wake up.</li>
          <li><strong>988</strong> — Suicide &amp; Crisis Lifeline, call or text, any time.</li>
          <li><strong>211</strong> — Community help: food, shelter, and local services.</li>
          <li><strong>1-800-484-3731</strong> — Never Use Alone: a volunteer stays on the line while you use.</li>
        </ul>
      </section>

      <section className="rounded-lg border p-4 space-y-2" aria-label="Overdose steps">
        <h2 className="text-xl font-semibold">If someone may be overdosing</h2>
        <ol className="list-decimal pl-5 space-y-1">
          {OVERDOSE_STEPS.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </section>

      <section className="rounded-lg border p-4 space-y-3" aria-label="Emergency contacts">
        <h2 className="text-xl font-semibold">People to call</h2>
        {confirmed.length > 0 ? (
          <ul className="space-y-2">
            {confirmed.map((contact) => (
              <li key={contact.id}>
                <strong>{contact.name}</strong>
                <span className="block text-sm text-muted-foreground">Phone number is kept in the app, not printed here — write it on the line below.</span>
                <span className="block border-b border-foreground/40 h-6" aria-label={`Phone number for ${contact.name}`} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No confirmed contacts in the app yet. Add them under Contacts, or write them below.</p>
        )}
        <WriteInLines label="More contacts to write in" lines={3} />
      </section>

      <section className="rounded-lg border p-4 space-y-4" aria-label="Write-in details">
        <h2 className="text-xl font-semibold">Write in by hand</h2>
        <WriteInLines label="Medications, allergies, and conditions" lines={3} />
        <WriteInLines label="Where my naloxone kit is kept" lines={1} />
        <WriteInLines label="My crisis plan — what helps me, and who to call first" lines={3} />
      </section>

      <p className="text-sm text-muted-foreground">This sheet is a planning aid, not a medical device. NarcoGuard does not detect overdoses or contact anyone. In an emergency, call 911.</p>

      <div className="print:hidden flex flex-wrap gap-2">
        <Button onClick={() => window.print()}>Print this sheet</Button>
        <p className="text-sm text-muted-foreground self-center">Tip: in the print dialog, turn off headers and footers for a clean page.</p>
      </div>
    </main>
  )
}
