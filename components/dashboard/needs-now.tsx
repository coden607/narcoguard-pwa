"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { readGuardianState, type GuardianState } from "@/lib/guardian-stability"
import { resourceKindsForNeeds } from "@/lib/maslow-resources"
import { needsNowFor } from "@/lib/needs-now"
import { cardSummary } from "@/lib/resource-display"
import { RESOURCE_LABELS, type NearbyResource, type ResourceKind } from "@/lib/resource-finder"
import { orderKindsByTime } from "@/lib/time-aware-needs"
import { isLowBandwidthActive } from "@/lib/low-bandwidth"

type NeedsLookup = {
  status: "ok" | "partial" | "unavailable"
  message?: string
  kinds: Record<string, { status: "ok" | "unavailable"; results: NearbyResource[]; fallback: { title: string; url: string }[] }>
}

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

const CHIP_TONE_CLASS: Record<string, string> = {
  open: "text-green-400",
  closed: "text-red-400",
  unknown: "text-muted-foreground",
}

/**
 * "What you might need now" on the dashboard. Shows only when the person enabled the
 * Guardian planner, is not paused, set a ZIP, and recorded a need (or the proactive
 * planner surfaced one). Fetches the same live directory lookup /stability uses, shows
 * at most the two most time-relevant kinds with their nearest listing, and links to
 * /stability for the full match. Directory listings are never a promise of a bed, meal,
 * or appointment; the card says to call first. Renders nothing otherwise, so the
 * dashboard stays clean for people who never opted in.
 */
export function NeedsNow() {
  const [state, setState] = useState<GuardianState | null>(null)
  const [lookup, setLookup] = useState<NeedsLookup | null>(null)
  const [failed, setFailed] = useState(false)
  const now = useMemo(() => new Date(), [])
  const today = useMemo(() => {
    if (!state) return null
    return state.entries.find((item) => item.date === localDate()) ?? { date: localDate(), needs: {} }
  }, [state])
  const plan = useMemo(() => (state && today ? needsNowFor(state, today, now) : null), [state, today, now])
  const kinds = useMemo(() => {
    if (!plan || plan.needs.length === 0) return []
    return orderKindsByTime(resourceKindsForNeeds(plan.needs), plan.boosts)
  }, [plan])
  const lowData = useMemo(() => {
    if (typeof window === "undefined") return false
    try {
      return isLowBandwidthActive(window.localStorage, (navigator as Navigator & { connection?: { saveData?: boolean } }).connection)
    } catch {
      // Storage can be blocked (private mode, denied permissions): low-data
      // mode is unknowable, so behave as if it were off and stay hidden.
      return false
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { setState(readGuardianState(window.localStorage)) } catch { /* storage blocked; stay hidden */ }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!plan || plan.needs.length === 0) return
    const controller = new AbortController()
    const url = `/api/resources/needs?zip=${encodeURIComponent(plan.zip)}${lowData ? "&web=0" : ""}`
    fetch(url, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json()) as NeedsLookup | { error?: string }
        if (!response.ok && !("kinds" in body)) throw new Error("lookup failed")
        return body as NeedsLookup
      })
      .then((body) => { if (!controller.signal.aborted) setLookup(body) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [plan, lowData])

  if (!plan || plan.needs.length === 0) return null
  const shown = kinds
    .flatMap((kind) => {
      const results = lookup?.kinds[kind]?.results ?? []
      if (results.length === 0) return []
      const boost = plan.boosts.find((item) => item.kinds.includes(kind))
      return [{ kind, top: results[0], reason: boost?.reason }]
    })
    .slice(0, 2)

  return (
    <section className="rounded-xl border border-primary/30 p-5 space-y-3" aria-live="polite" data-testid="needs-now">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">What you might need now</h2>
        <Link href="/stability" className="underline text-sm text-primary">See all matched resources</Link>
      </div>
      <p className="text-sm text-muted-foreground">From needs you recorded in your planner, matched to nearby public directories. Listings are not a promise of a bed, meal, or appointment — call first.</p>
      {shown.length === 0 && !failed && <p className="text-sm">Checking nearby public directories…</p>}
      {shown.length === 0 && failed && <p className="text-sm">The live directories did not respond. <Link href="/stability" className="underline text-primary">Open your planner</Link> for directory links.</p>}
      {shown.length > 0 && <ul className="space-y-3">
        {shown.map(({ kind, top, reason }: { kind: ResourceKind; top: NearbyResource; reason?: string }) => {
          const summary = cardSummary(top, now)
          return <li key={kind} className="rounded border p-3">
            <strong>{RESOURCE_LABELS[kind]}: {top.name}</strong>
            {top.distanceMiles !== undefined && <span className="text-sm"> · {top.distanceMiles} mi</span>}
            <span className="text-sm"> · <span className={`font-semibold ${CHIP_TONE_CLASS[summary.chip.tone]}`}>{summary.chip.label}</span></span>
            {reason && <span className="block text-sm text-muted-foreground">{reason}</span>}
            <span className="block text-xs text-muted-foreground">Source: {top.source}. Call first to confirm current availability, eligibility, price, and hours.</span>
            <span className="block text-sm space-x-3 mt-1">
              {top.phone && <a className="underline text-primary" href={"tel:" + top.phone.replace(/[^\d+]/g, "")}>Call</a>}
              <Link href="/stability" className="underline text-primary">Details</Link>
            </span>
          </li>
        })}
      </ul>}
      {lowData && <p className="text-xs text-muted-foreground">Low data mode is on: fresh web leads are skipped.</p>}
    </section>
  )
}
