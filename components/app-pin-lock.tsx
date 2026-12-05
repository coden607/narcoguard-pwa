"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { isEmergencyPrimary } from "@/lib/emergency-routes"
import { hasAppPin, verifyAppPin } from "@/lib/app-pin"
import { browserStorage } from "@/lib/browser-storage"
import { Button } from "@/components/ui/button"

/**
 * Optional app lock (#209). When a PIN is set, the app locks on every fresh
 * load and unlocks for the session only. The lock engages after mount (the
 * same pattern the app uses for other on-device settings), so content may
 * flash briefly on load. Emergency paths are never gated: this overlay never
 * appears on emergency-primary pages, and it always offers a no-PIN way to
 * the 911 script.
 */
export function AppPinLock({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [locked, setLocked] = useState(false)
  const [pin, setPin] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  // Read the PIN flag after mount (the same deferred-read pattern as the
  // Guardian life-support tools): the value lives in browser storage, so it
  // cannot be read during server render, and the lint rule forbids a
  // synchronous setState inside an effect.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { setLocked(hasAppPin(browserStorage())) } catch { setLocked(false) }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  if (!locked || (pathname && isEmergencyPrimary(pathname))) return <>{children}</>

  const unlock = async () => {
    setBusy(true)
    setError("")
    const ok = await verifyAppPin(browserStorage(), pin)
    setBusy(false)
    if (ok) {
      setLocked(false)
      setPin("")
    } else {
      setError("Wrong PIN — try again.")
    }
  }

  return (
    <>
      {children}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 p-4" role="dialog" aria-modal="true" aria-label="App locked">
        <div className="w-full max-w-sm space-y-4 rounded-xl border p-6 bg-background">
          <h1 className="text-2xl font-bold">NarcoGuard is locked</h1>
          <p className="text-sm text-muted-foreground">Enter your PIN to unlock. The lock lives on this phone only and unlocks for this session.</p>
          <label className="block text-sm font-medium">PIN
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
              onKeyDown={(event) => { if (event.key === "Enter") void unlock() }}
              className="mt-1 w-full rounded-md border p-2 bg-background"
              aria-label="App PIN"
            />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" onClick={() => void unlock()} disabled={busy || pin.length < 4}>{busy ? "Checking…" : "Unlock"}</Button>
          <p className="text-sm text-center">
            <Link href="/911-script" className="underline text-primary">Emergency? No PIN needed — open the 911 script</Link>
          </p>
        </div>
      </div>
    </>
  )
}
