import { parseCellKey } from "@/lib/hero-alerts"
import { sendEmptyWebPush, vapidConfigured } from "@/lib/hero-push"
import {
  isVerificationLevel,
  matchRealtimeHeroes,
  realtimeStatus,
  ringCells,
  waveRing,
  type HeroVerificationLevel,
  type RealtimeHero,
} from "@/lib/hero-realtime"
import { heroServerRest } from "@/lib/supabase-auth"

// Server side of real-time Hero alerting. Every entry point re-checks the
// flag: with HERO_REALTIME_ENABLED unset (the default) nothing here sends
// anything. Delivery receipts are recorded in hero_alert_deliveries when
// that migration has been applied; until then sends still work but receipts
// report recorded:false instead of pretending.

type AvailabilityRow = {
  auth_user_id: string
  cell: string
  available_until: string
  paused: boolean
  emergency_ready?: boolean
  naloxone_on_call?: boolean
  updated_at?: string
  last_heartbeat_at?: string | null
}
type CertificationRow = { auth_user_id: string; expires_at: string; enrolled: boolean }
type VerificationRow = { auth_user_id: string; level: string }
type SubscriptionRow = { id: string; auth_user_id: string; endpoint: string }

const inList = (values: string[]) => values.map((v) => `"${v}"`).join(",")

async function fetchHeroes(requestCell: string, wave: number): Promise<RealtimeHero[]> {
  const origin = parseCellKey(requestCell)
  if (!origin) return []
  const cells = inList(ringCells(origin, waveRing(wave)))
  const availability = await heroServerRest(
    `hero_availability?select=auth_user_id,cell,available_until,paused,emergency_ready,naloxone_on_call,updated_at,last_heartbeat_at&paused=eq.false&emergency_ready=eq.true&naloxone_on_call=eq.true&available_until=gt.${new Date().toISOString()}&cell=in.(${encodeURIComponent(cells)})`,
  ).catch(() => null)
  // last_heartbeat_at arrives with the realtime migration; retry without it
  // so matching still works (presence then falls back to updated_at).
  const rows: AvailabilityRow[] = availability?.ok
    ? ((await availability.json()) as AvailabilityRow[])
    : await (async () => {
        const fallback = await heroServerRest(
          `hero_availability?select=auth_user_id,cell,available_until,paused,emergency_ready,naloxone_on_call,updated_at&paused=eq.false&emergency_ready=eq.true&naloxone_on_call=eq.true&available_until=gt.${new Date().toISOString()}&cell=in.(${encodeURIComponent(cells)})`,
        ).catch(() => null)
        return fallback?.ok ? ((await fallback.json()) as AvailabilityRow[]) : []
      })()
  if (rows.length === 0) return []

  const ids = inList(rows.map((r) => r.auth_user_id))
  const [certs, verifications] = await Promise.all([
    heroServerRest(`hero_certifications?select=auth_user_id,expires_at,enrolled&auth_user_id=in.(${encodeURIComponent(ids)})`).catch(() => null),
    heroServerRest(`hero_verifications?select=auth_user_id,level&auth_user_id=in.(${encodeURIComponent(ids)})`).catch(() => null),
  ])
  const certById = new Map<string, CertificationRow>()
  if (certs?.ok) for (const row of (await certs.json()) as CertificationRow[]) certById.set(row.auth_user_id, row)
  const levelById = new Map<string, HeroVerificationLevel>()
  if (verifications?.ok) {
    for (const row of (await verifications.json()) as VerificationRow[]) {
      if (isVerificationLevel(row.level)) levelById.set(row.auth_user_id, row.level)
    }
  }

  return rows.flatMap((row) => {
    const cert = certById.get(row.auth_user_id)
    if (!cert?.enrolled) return []
    const heartbeat = row.last_heartbeat_at ?? row.updated_at
    return [{
      heroId: row.auth_user_id,
      cell: row.cell,
      availableUntil: Date.parse(row.available_until),
      paused: row.paused,
      emergencyReady: row.emergency_ready === true,
      naloxoneOnCall: row.naloxone_on_call === true,
      certificateExpiresAt: Date.parse(cert.expires_at),
      lastHeartbeatAt: heartbeat ? Date.parse(heartbeat) : null,
      verification: levelById.get(row.auth_user_id) ?? null,
    }]
  })
}

async function alreadyNotified(requestId: string): Promise<Set<string>> {
  const response = await heroServerRest(
    `hero_alert_deliveries?select=hero_id&request_id=eq.${encodeURIComponent(requestId)}`,
  ).catch(() => null)
  if (!response?.ok) return new Set()
  const rows = (await response.json()) as { hero_id: string }[]
  return new Set(rows.map((r) => r.hero_id))
}

async function recordDelivery(input: {
  requestId: string
  heroId: string
  wave: number
  status: "sent" | "failed"
}): Promise<boolean> {
  const now = new Date().toISOString()
  const response = await heroServerRest("hero_alert_deliveries?on_conflict=request_id,hero_id,channel", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      request_id: input.requestId,
      hero_id: input.heroId,
      wave: input.wave,
      channel: "push",
      status: input.status,
      sent_at: input.status === "sent" ? now : null,
      failed_at: input.status === "failed" ? now : null,
    }),
  }).catch(() => null)
  return Boolean(response?.ok)
}

export interface NotifyWaveResult {
  live: boolean
  wave: number
  matched: number
  pushSent: number
  pushFailed: number
  receiptsRecorded: boolean
}

/**
 * Notify one escalation wave for an emergency request: match verified,
 * present, opted-in Heroes in the wave's ring and send generic Web Push
 * (no requester detail on the lock screen). Supabase Realtime subscribers
 * see the hero_alert_deliveries insert when the migration's publication is
 * applied; push is the wake-up channel either way. No SMS, ever.
 */
export async function notifyRealtimeWave(input: {
  requestId: string
  requestCell: string
  wave: number
}): Promise<NotifyWaveResult> {
  const status = realtimeStatus(process.env)
  const empty = { live: false, wave: input.wave, matched: 0, pushSent: 0, pushFailed: 0, receiptsRecorded: false }
  if (!status.live) return empty

  const [heroes, notified] = await Promise.all([
    fetchHeroes(input.requestCell, input.wave),
    alreadyNotified(input.requestId),
  ])
  const matched = matchRealtimeHeroes({
    requestCell: input.requestCell,
    heroes,
    wave: input.wave,
    required: status.verificationRequired,
    alreadyNotified: notified,
  })
  if (matched.length === 0) return { ...empty, live: true }

  let subscriptions: SubscriptionRow[] = []
  if (vapidConfigured(process.env)) {
    const ids = inList(matched.map((h) => h.heroId))
    const response = await heroServerRest(
      `hero_push_subscriptions?select=id,auth_user_id,endpoint&enabled=eq.true&auth_user_id=in.(${encodeURIComponent(ids)})`,
    ).catch(() => null)
    if (response?.ok) subscriptions = (await response.json()) as SubscriptionRow[]
  }

  let pushSent = 0
  let pushFailed = 0
  let receiptsRecorded = false
  await Promise.allSettled(matched.map(async (hero) => {
    const own = subscriptions.filter((s) => s.auth_user_id === hero.heroId)
    let sent = false
    for (const subscription of own) {
      const result = await sendEmptyWebPush(subscription.endpoint, process.env).catch(() => ({ ok: false, status: 0 }))
      if (result.ok) sent = true
      if (result.status === 404 || result.status === 410) {
        await heroServerRest(`hero_push_subscriptions?id=eq.${encodeURIComponent(subscription.id)}`, {
          method: "DELETE",
          headers: { Prefer: "return=minimal" },
        }).catch(() => null)
      }
    }
    if (sent) pushSent++
    else pushFailed++
    if (await recordDelivery({ requestId: input.requestId, heroId: hero.heroId, wave: input.wave, status: sent ? "sent" : "failed" })) {
      receiptsRecorded = true
    }
  }))

  // Stamp escalation bookkeeping when the migration columns exist; harmless
  // no-op failure before it is applied.
  await heroServerRest(`hero_requests?id=eq.${encodeURIComponent(input.requestId)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      escalation_wave: input.wave,
      ack_deadline_at: new Date(Date.now() + status.ackWindowMs).toISOString(),
      ...(input.wave === 0 ? { first_notified_at: new Date().toISOString() } : {}),
    }),
  }).catch(() => null)

  return { live: true, wave: input.wave, matched: matched.length, pushSent, pushFailed, receiptsRecorded }
}
