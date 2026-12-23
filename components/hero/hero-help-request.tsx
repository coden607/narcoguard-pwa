"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { HERO_CONTACT_METHODS, HERO_RESOURCE_KINDS, HERO_RESOURCE_LABELS, type HeroContactMethod, type HeroResourceKind } from "@/lib/hero-alerts"
import { requesterStatusText, type HeroRequestStatus } from "@/lib/hero-lifecycle"
import { locationFailureNote, resolveCoarseLocation } from "@/lib/location"
import { ZipFallbackInput } from "@/components/location/zip-fallback-input"

type TrackedRequest = { id: string; token: string; kind: "emergency" | "resource"; resourceKind?: HeroResourceKind }

const STORAGE_KEY = "narcoguard_hero_request_v1"

// EXACT-SHARE EXCEPTION: precise coordinates are read only when the person has
// explicitly ticked "Share my exact location only with the Hero who accepts"
// below. Without that opt-in, send() uses resolveCoarseLocation (~1 km) and no
// precise value ever leaves the device. Keep-vs-coarsen for this exception is
// Steve's pending decision; behavior is unchanged, labeling is explicit.
const exactLocationOnce = () => new Promise<{ lat: number; lon: number }>((resolve, reject) => {
  if (!("geolocation" in navigator)) return reject(new Error("Location is unavailable in this browser, so your exact location cannot be shared."))
  navigator.geolocation.getCurrentPosition(
    (position) => resolve({ lat: position.coords.latitude, lon: position.coords.longitude }),
    () => reject(new Error("Your exact location could not be read. Check location permission (on iPhone/iPad: Settings > Privacy & Security > Location Services), or untick exact-location sharing and use a meeting point or ZIP code.")),
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 120_000 },
  )
})

export function HeroHelpRequest() {
  const [kind, setKind] = useState<HeroResourceKind>("naloxone")
  const [called911, setCalled911] = useState(false)
  const [emergency, setEmergency] = useState(false)
  const [shareExact, setShareExact] = useState(false)
  const [meetingNote, setMeetingNote] = useState("")
  const [shareContact, setShareContact] = useState(false)
  const [contactMethod, setContactMethod] = useState<HeroContactMethod>("text")
  const [contactValue, setContactValue] = useState("")
  const [tracked, setTracked] = useState<TrackedRequest | null>(null)
  const [requestStatus, setRequestStatus] = useState<HeroRequestStatus | "expired" | "">("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [zip, setZip] = useState("")

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) setTracked(JSON.parse(raw) as TrackedRequest)
      } catch {}
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!tracked) return
    const check = async () => {
      try {
        const response = await fetch(`/api/heroes/alerts?requestId=${encodeURIComponent(tracked.id)}&token=${encodeURIComponent(tracked.token)}`, { cache: "no-store" })
        const body = await response.json() as { request?: { status?: HeroRequestStatus | "expired"; accepted?: boolean; completed?: boolean } }
        if (body.request?.status) setRequestStatus(body.request.status)
        if (body.request?.completed || body.request?.status === "cancelled" || body.request?.status === "expired") {
          window.clearInterval(timer)
        }
      } catch {}
    }
    void check()
    const timer = window.setInterval(() => void check(), 10_000)
    return () => window.clearInterval(timer)
  }, [tracked])

  const send = async () => {
    setBusy(true)
    setNote(shareExact
      ? "Requesting your exact location once, to share only with the Hero who accepts…"
      : "Requesting your approximate location once to find nearby Heroes…")
    try {
      const place = shareExact ? await exactLocationOnce() : await resolveCoarseLocation({ zip })
      const response = await fetch("/api/heroes/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(emergency ? {
          action: "request",
          lat: place.lat,
          lon: place.lon,
          called911,
          shareExact,
        } : {
          action: "resource-request",
          lat: place.lat,
          lon: place.lon,
          resourceKind: kind,
          shareExact,
          meetingNote: meetingNote.trim(),
          shareContact,
          contactMethod,
          contactValue: contactValue.trim(),
        }),
      })
      const body = await response.json() as { sent?: boolean; requestId?: string; requestToken?: string; note?: string; error?: string }
      if (!response.ok || !body.sent || !body.requestId || !body.requestToken) {
        setNote(body.error ?? "The request could not be sent.")
        return
      }
      const next: TrackedRequest = {
        id: body.requestId,
        token: body.requestToken,
        kind: emergency ? "emergency" : "resource",
        ...(!emergency ? { resourceKind: kind } : {}),
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      setTracked(next)
      setRequestStatus("open")
      setNote(body.note ?? "Request posted.")
    } catch (error) {
      setNote(locationFailureNote(error, error instanceof Error ? error.message : "Your location is required to find nearby Heroes."))
    } finally {
      setBusy(false)
    }
  }

  const cancel = async () => {
    if (!tracked) return
    setBusy(true)
    try {
      const response = await fetch("/api/heroes/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", requestId: tracked.id, requestToken: tracked.token }),
      })
      const body = await response.json() as { cancelled?: boolean; error?: string }
      if (body.cancelled) {
        setRequestStatus("cancelled")
        setNote("Request cancelled.")
      } else setNote(body.error ?? "Could not cancel the request.")
    } finally {
      setBusy(false)
    }
  }

  const clear = () => {
    localStorage.removeItem(STORAGE_KEY)
    setTracked(null)
    setRequestStatus("")
    setNote("")
  }

  if (tracked) return <section className="rounded-xl border p-4 space-y-3" data-testid="hero-request-status">
    <h3 className="font-semibold">{tracked.kind === "emergency" ? "Emergency Hero request" : `${tracked.resourceKind ? HERO_RESOURCE_LABELS[tracked.resourceKind] : "Resource"} request`}</h3>
    <p className="text-sm">Status: <strong>{requestStatus === "expired" ? "Expired" : requestStatus ? requesterStatusText(requestStatus) : "Checking…"}</strong></p>
    {requestStatus === "open" && <p className="text-sm text-muted-foreground">Nearby matching Heroes can see the request. A volunteer response is not guaranteed.</p>}
    {requestStatus === "accepted" && <p className="text-sm">A matching Hero accepted the request. They have not marked themselves on the way yet.</p>}
    {requestStatus === "en_route" && <p className="text-sm">The Hero marked themselves on the way. For emergencies, continue following 911 while waiting.</p>}
    {requestStatus === "arrived" && <p className="text-sm">The Hero marked themselves arrived. Only use the agreed handoff/location and keep emergency services involved when applicable.</p>}
    {requestStatus === "completed" && <><p className="text-sm">The Hero marked this request completed.</p><p className="text-xs text-muted-foreground">If you both want ongoing contact, you can exchange NarcoGuard Community handles. The help request itself never automatically connects profiles.</p></>}
    {requestStatus === "expired" && <p className="text-sm">No Hero accepted before this request expired. Create a new request if you still need help.</p>}
    <div className="flex gap-2">
      {["open","accepted","en_route","arrived"].includes(requestStatus) && <Button variant="outline" onClick={() => void cancel()} disabled={busy}>Cancel request</Button>}
      {["completed","cancelled","expired"].includes(requestStatus) && <Button variant="outline" onClick={clear}>Clear</Button>}
    </div>
    {note && <p role="status" className="text-sm">{note}</p>}
  </section>

  return <section className="rounded-xl border p-4 space-y-4" data-testid="hero-help-request">
    <div>
      <h3 className="font-semibold">Ask a nearby Hero</h3>
      <p className="text-sm text-muted-foreground">Request emergency backup or practical help. Only an approximate area (about 1 km) is used to find nearby Heroes, and your identity is not posted to the network. Your exact location is shared only if you tick the exact-location box below.</p>
    </div>

    <label className="flex items-start gap-2 border rounded p-3">
      <input type="checkbox" checked={emergency} onChange={(event)=>setEmergency(event.target.checked)} />
      <span><strong>This is an emergency.</strong> I want a trained Hero as extra help while EMS is coming.</span>
    </label>

    {emergency ? <label className="flex items-start gap-2 border rounded p-3">
      <input type="checkbox" checked={called911} onChange={(event)=>setCalled911(event.target.checked)} />
      <span>I have called 911 or someone is calling now. Heroes supplement EMS; they do not replace it.</span>
    </label> : <label className="block text-sm">What do you need?
      <select className="block mt-1 w-full border rounded p-2 bg-background" value={kind} onChange={(event)=>setKind(event.target.value as HeroResourceKind)}>
        {HERO_RESOURCE_KINDS.map((value)=><option key={value} value={value}>{HERO_RESOURCE_LABELS[value]}</option>)}
      </select>
    </label>}

    <label className="flex items-start gap-2 border rounded p-3">
      <input type="checkbox" checked={shareExact} onChange={(event)=>setShareExact(event.target.checked)} />
      <span><strong>Share my exact location only with the Hero who accepts.</strong> This sends your exact location — not just your approximate area — encrypted at rest, and it is cleared when the request is completed or cancelled. Leave this unticked to share only your approximate area.</span>
    </label>

    {!emergency && <label className="block text-sm">{kind === "other" ? "What practical help do you need? / handoff note" : "Meeting point or handoff note (optional if exact location is shared)"}
      <input
        className="block mt-1 w-full border rounded p-2 bg-background"
        maxLength={240}
        value={meetingNote}
        onChange={(event)=>setMeetingNote(event.target.value)}
        placeholder={kind === "other" ? "Example: help getting laundry done or making a phone call. Do not include private medical details." : "Example: library front entrance. Do not include private medical details."}
      />
      <span className="mt-1 block text-xs text-muted-foreground">This note is not shown publicly; it is revealed only to the Hero who accepts the request.</span>
    </label>}


    {!emergency && <div className="rounded border p-3 space-y-3">
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={shareContact} onChange={(event)=>setShareContact(event.target.checked)} />
        <span><strong>Share one contact method only with the Hero who accepts.</strong> This is optional. NarcoGuard encrypts it at rest and clears it when the request is completed or cancelled.</span>
      </label>
      {shareContact && <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">Contact method
          <select
            className="block mt-1 w-full border rounded p-2 bg-background"
            value={contactMethod}
            onChange={(event)=>setContactMethod(event.target.value as HeroContactMethod)}
          >
            {HERO_CONTACT_METHODS.map((method)=><option key={method} value={method}>{method === "community-handle" ? "NarcoGuard Community handle" : method[0].toUpperCase() + method.slice(1)}</option>)}
          </select>
        </label>
        <label className="text-sm">Contact value
          <input
            className="block mt-1 w-full border rounded p-2 bg-background"
            maxLength={160}
            value={contactValue}
            onChange={(event)=>setContactValue(event.target.value)}
            placeholder={contactMethod === "email" ? "name@example.com" : contactMethod === "community-handle" ? "your_handle" : "Phone number"}
          />
        </label>
      </div>}
      <p className="text-xs text-muted-foreground">No profile, recovery history, email, phone number, or Community handle is shared unless you explicitly enter and approve that specific contact method here.</p>
    </div>}

    {!shareExact && <ZipFallbackInput id="hero-request-zip" value={zip} onChange={setZip} disabled={busy} />}
    {shareExact && <p className="text-xs text-muted-foreground">Exact-location sharing uses this device&apos;s location, so the ZIP option is hidden while it is ticked.</p>}

    {emergency && !shareExact && <p className="text-xs text-amber-300">Coarse area only: Heroes see your approximate area, not your exact location. Tick the box above only if you want the Hero who accepts to receive your exact location.</p>}

    <Button onClick={() => void send()} disabled={busy || (emergency && !called911) || (!emergency && !shareExact && !meetingNote.trim()) || (!emergency && kind === "other" && !meetingNote.trim()) || (!emergency && shareContact && !contactValue.trim())}>
      {busy ? "Posting…" : emergency ? "Request nearby emergency Hero" : `Request ${HERO_RESOURCE_LABELS[kind]}`}
    </Button>
    <p className="text-xs text-muted-foreground">NarcoGuard cannot guarantee a Hero or resource is available. For immediate danger, call 911.</p>
    {note && <p role="status" className="text-sm">{note}</p>}
  </section>
}
