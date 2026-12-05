"use client"

import Link from "next/link"
import { useState } from "react"
import { APP_PIN_MAX_LENGTH, APP_PIN_MIN_LENGTH, clearAppPin, hasAppPin, isValidPin, setAppPin, verifyAppPin } from "@/lib/app-pin"
import { browserStorage } from "@/lib/browser-storage"
import { Button } from "@/components/ui/button"

/**
 * App lock settings (#209): set, change, or remove an optional PIN. Works
 * without an account; the PIN hash lives on this phone only. Emergency paths
 * are never locked, and the lock always offers a no-PIN way to the 911
 * script. If the PIN is forgotten there is no recovery: uninstalling the
 * app removes the lock, and the on-device data goes with it.
 */
export default function AppLockPage() {
  const [hasPin, setHasPin] = useState(() => {
    try { return hasAppPin(browserStorage()) } catch { return false }
  })
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirm, setConfirm] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)

  const digitsOnly = (value: string) => value.replace(/\D/g, "").slice(0, APP_PIN_MAX_LENGTH)

  const save = async () => {
    setBusy(true)
    setNote("")
    if (!isValidPin(next)) {
      setNote(`Use ${APP_PIN_MIN_LENGTH}–${APP_PIN_MAX_LENGTH} digits.`)
      setBusy(false)
      return
    }
    if (next !== confirm) {
      setNote("The two new PINs do not match.")
      setBusy(false)
      return
    }
    if (hasPin && !(await verifyAppPin(browserStorage(), current))) {
      setNote("The current PIN is wrong.")
      setBusy(false)
      return
    }
    const ok = await setAppPin(browserStorage(), next)
    setBusy(false)
    if (ok) {
      setHasPin(true)
      setCurrent("")
      setNext("")
      setConfirm("")
      setNote("PIN saved. The app will ask for it on every fresh load.")
    } else {
      setNote("That PIN could not be saved.")
    }
  }

  const remove = async () => {
    setBusy(true)
    setNote("")
    if (!(await verifyAppPin(browserStorage(), current))) {
      setNote("The current PIN is wrong.")
      setBusy(false)
      return
    }
    clearAppPin(browserStorage())
    setHasPin(false)
    setCurrent("")
    setBusy(false)
    setNote("Lock removed. The app will no longer ask for a PIN.")
  }

  return (
    <main className="max-w-2xl mx-auto p-4 sm:p-8 space-y-6">
      <nav>
        <Link href="/" className="underline text-primary">← NarcoGuard dashboard</Link>
      </nav>
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">App lock</h1>
        <p className="text-muted-foreground">An optional PIN for this phone. It works without an account, and it never locks emergency help: the 911 script and other emergency pages always open without a PIN, and the lock screen always offers a no-PIN way to them.</p>
      </header>

      <section className="rounded-lg border p-4 space-y-3" aria-label="PIN settings">
        <h2 className="text-xl font-semibold">{hasPin ? "Change or remove your PIN" : "Set a PIN"}</h2>
        {hasPin && (
          <label className="block text-sm font-medium">Current PIN
            <input type="password" inputMode="numeric" autoComplete="off" maxLength={APP_PIN_MAX_LENGTH} value={current} onChange={(event) => setCurrent(digitsOnly(event.target.value))} className="mt-1 w-full rounded-md border p-2 bg-background" aria-label="Current PIN" />
          </label>
        )}
        <label className="block text-sm font-medium">New PIN ({APP_PIN_MIN_LENGTH}–{APP_PIN_MAX_LENGTH} digits)
          <input type="password" inputMode="numeric" autoComplete="off" maxLength={APP_PIN_MAX_LENGTH} value={next} onChange={(event) => setNext(digitsOnly(event.target.value))} className="mt-1 w-full rounded-md border p-2 bg-background" aria-label="New PIN" />
        </label>
        <label className="block text-sm font-medium">Repeat new PIN
          <input type="password" inputMode="numeric" autoComplete="off" maxLength={APP_PIN_MAX_LENGTH} value={confirm} onChange={(event) => setConfirm(digitsOnly(event.target.value))} className="mt-1 w-full rounded-md border p-2 bg-background" aria-label="Repeat new PIN" />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save()} disabled={busy || !isValidPin(next) || next !== confirm}>{hasPin ? "Change PIN" : "Set PIN"}</Button>
          {hasPin && <Button variant="outline" onClick={() => void remove()} disabled={busy || current.length < APP_PIN_MIN_LENGTH}>Remove lock</Button>}
        </div>
        {note && <p role="status" className="text-sm">{note}</p>}
      </section>

      <section className="rounded-lg border p-4 space-y-2" aria-label="How the lock works">
        <h2 className="text-xl font-semibold">How it works</h2>
        <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
          <li>Only a salted hash of your PIN is stored, on this phone. NarcoGuard never sees your PIN.</li>
          <li>The app locks on every fresh load and unlocks for that session only.</li>
          <li>If you forget your PIN there is no recovery: uninstalling the app removes the lock, and your on-device data goes with it.</li>
          <li>The lock engages after the app loads, so content may flash briefly before it appears.</li>
        </ul>
      </section>
    </main>
  )
}
