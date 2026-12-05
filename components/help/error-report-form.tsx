"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { browserLabel } from "@/lib/error-reports"

// Consent-based error reporting. Nothing is sent unless the person fills in
// the form, ticks consent, and presses send. The preview below shows exactly
// what leaves the device: their words, the error text, the page path (no
// query), the app version, and a coarse browser label. No name, health,
// location, contacts, or anything that identifies them.

export function ErrorReportForm() {
  const [message, setMessage] = useState("")
  const [errorText, setErrorText] = useState("")
  const [consent, setConsent] = useState(false)
  const [appVersion, setAppVersion] = useState("unknown")
  const [pagePath] = useState(() => (typeof window === "undefined" ? "/help" : window.location.pathname))
  const [browser] = useState(() =>
    typeof window === "undefined" ? "Unknown browser on Unknown OS" : browserLabel(window.navigator.userAgent),
  )
  const [busy, setBusy] = useState(false)
  const [sentId, setSentId] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch("/api/app-version", { cache: "no-store" })
      .then((response) => response.json())
      .then((body: { version?: string }) => {
        if (!cancelled && typeof body.version === "string" && body.version.trim()) setAppVersion(body.version.trim())
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const send = async () => {
    setFormError(null)
    setBusy(true)
    try {
      const response = await fetch("/api/error-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, errorText: errorText || undefined, pagePath, appVersion, browser, consent }),
      })
      const body = (await response.json().catch(() => ({}))) as { id?: string; error?: string }
      if (!response.ok) {
        setFormError(body.error ?? "The report could not be sent. Check your connection and try again.")
        return
      }
      setSentId(typeof body.id === "string" ? body.id.slice(0, 8) : null)
      setMessage("")
      setErrorText("")
      setConsent(false)
    } catch {
      setFormError("The report could not be sent. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  if (sentId) {
    return (
      <div className="space-y-2" role="status">
        <p className="font-semibold">Thanks — your report was received.</p>
        <p className="text-sm text-muted-foreground">
          Reference {sentId}. Only what you agreed to send left this device.
        </p>
        <Button type="button" variant="outline" onClick={() => setSentId(null)}>
          Send another report
        </Button>
      </div>
    )
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <label className="block text-sm">
        <span className="block font-medium">What went wrong?</span>
        <textarea
          className="mt-1 w-full min-h-24 rounded border bg-background p-2"
          maxLength={1000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="What you were doing, and what happened instead."
          required
        />
      </label>
      <label className="block text-sm">
        <span className="block font-medium">Error text you saw (optional)</span>
        <textarea
          className="mt-1 w-full min-h-20 rounded border bg-background p-2"
          maxLength={2000}
          value={errorText}
          onChange={(event) => setErrorText(event.target.value)}
          placeholder="Paste the error message here, if there was one."
        />
      </label>
      <div className="rounded border p-3 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">What will be sent</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your words above</li>
          <li>Page: {pagePath}</li>
          <li>App version: {appVersion.slice(0, 12)}</li>
          <li>Browser: {browser}</li>
        </ul>
        <p>Nothing else. No name, health details, location, contacts, or anything that identifies you.</p>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
        <span>I agree to send this error report with the details listed above.</span>
      </label>
      {formError && (
        <p className="text-sm" role="alert">
          {formError}
        </p>
      )}
      <Button type="submit" disabled={busy || !consent || !message.trim()}>
        {busy ? "Sending…" : "Send error report"}
      </Button>
    </form>
  )
}
