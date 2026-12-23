import { createHash, timingSafeEqual } from "node:crypto"
import { clientKey, isSameOrigin, json, readJson } from "@/lib/api-helpers"
import { cellKey, cellOf } from "@/lib/hero-alerts"
import {
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_TTL_MS,
  isVerificationLevel,
  nextEscalation,
  realtimeStatus,
  simulateIncident,
  syntheticHeroes,
} from "@/lib/hero-realtime"
import { notifyRealtimeWave } from "@/lib/hero-realtime-server"
import { getAuthContext, heroServerRest } from "@/lib/supabase-auth"

// Real-time Hero network control surface.
//
// - GET: honest status (flag default OFF), verification requirement, and the
//   signed-in Hero's own verification level when known.
// - POST heartbeat: presence keep-alive for an available Hero. No location
//   is sent or stored; the coarse cell already on the availability row is
//   untouched. Presence auto-expires after HEARTBEAT_TTL_MS without one.
// - POST ack: a notified Hero acknowledges; stops escalation for them and
//   stamps the request. (Accepting the request itself stays in /alerts.)
// - POST simulate: synthetic heroes only, virtual clock, no database, no
//   push — measures the trigger-to-notification path without alerting anyone.
// - POST escalate: cron-only (HERO_ESCALATION_SECRET). Widens the ring for
//   open emergency requests whose ack window passed with no ack/accept.

export const dynamic = "force-dynamic"

const recentSimulations = new Map<string, number[]>()
function simulationLimited(key: string) {
  const now = Date.now()
  const hits = (recentSimulations.get(key) ?? []).filter((at) => now - at < 10 * 60_000)
  hits.push(now)
  recentSimulations.set(key, hits)
  return hits.length > 20
}

function secretMatches(given: string | null, expected: string | undefined) {
  if (!given || !expected) return false
  const a = createHash("sha256").update(given).digest()
  const b = createHash("sha256").update(expected).digest()
  return timingSafeEqual(a, b)
}

async function ownVerification(userId: string) {
  const response = await heroServerRest(
    `hero_verifications?select=level,approved_at&auth_user_id=eq.${encodeURIComponent(userId)}`,
  ).catch(() => null)
  if (!response?.ok) return { level: null, recorded: false }
  const [row] = (await response.json()) as { level: string; approved_at: string | null }[]
  return { level: row && isVerificationLevel(row.level) ? row.level : null, recorded: Boolean(row) }
}

export async function GET() {
  const status = realtimeStatus(process.env)
  const auth = await getAuthContext().catch(() => null)
  const verification = auth ? await ownVerification(auth.user.id) : { level: null, recorded: false }
  return json({
    ...status,
    heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
    heartbeatTtlMs: HEARTBEAT_TTL_MS,
    authenticated: Boolean(auth),
    myVerification: verification.level,
    myVerificationRecorded: verification.recorded,
    note: status.live
      ? "Real-time alerts reach verified, opted-in, currently-available Heroes. 911 stays primary."
      : "Hero signup, certification, enrollment and on-call readiness work now. Real-time emergency alerts are not enabled in this environment.",
  })
}

export async function POST(request: Request) {
  const body = await readJson(request)
  if (!body) return json({ error: "Invalid request" }, 400)
  const status = realtimeStatus(process.env)

  if (body.action === "simulate") {
    if (!isSameOrigin(request)) return json({ error: "Cross-origin request rejected" }, 403)
    if (simulationLimited(clientKey(request))) return json({ error: "Too many simulations. Wait a few minutes." }, 429)
    const cell = typeof body.lat === "number" && typeof body.lon === "number"
      ? cellOf(body.lat, body.lon)
      : null
    const requestCell = cell ? cellKey(cell) : "842:-1519"
    const now = Date.now()
    const heroes = syntheticHeroes(requestCell, now)
    const ackHero = body.ackScenario === "near" ? "sim-near-1" : body.ackScenario === "far" ? "sim-far-1" : null
    const started = performance.now()
    const result = await simulateIncident({
      called911: body.called911,
      requestCell,
      heroes,
      required: status.verificationRequired,
      ackWindowMs: status.ackWindowMs,
      channelLatencyMs: typeof body.channelLatencyMs === "number" ? Math.min(10_000, Math.max(0, body.channelLatencyMs)) : 250,
      ack: ackHero ? { heroId: ackHero, afterMs: 5_000 } : null,
      now,
    })
    const computeMs = Math.round((performance.now() - started) * 100) / 100
    return json({
      ...result,
      computeMs,
      verificationRequired: status.verificationRequired,
      note: "Simulation only: synthetic Heroes, virtual clock, nobody was alerted. Channel latency is an assumption, not a measured push delivery time.",
    }, result.ok ? 200 : 400)
  }

  if (body.action === "escalate") {
    if (!secretMatches(request.headers.get("x-hero-escalation-secret"), process.env.HERO_ESCALATION_SECRET)) {
      return json({ error: "Not authorized." }, 401)
    }
    if (!status.live) return json({ live: false, escalated: 0, reason: status.reason })
    const open = await heroServerRest(
      `hero_requests?select=id,cell,status,expires_at,escalation_wave,first_notified_at,ack_deadline_at&kind=eq.emergency&status=eq.open&expires_at=gt.${new Date().toISOString()}`,
    ).catch(() => null)
    if (!open?.ok) return json({ error: "Escalation bookkeeping is not available yet (migration pending)." }, 503)
    const rows = (await open.json()) as {
      id: string
      cell: string
      expires_at: string
      escalation_wave: number | null
      first_notified_at: string | null
    }[]
    let escalated = 0
    for (const row of rows) {
      if (!row.first_notified_at) continue
      const next = nextEscalation(
        {
          wave: row.escalation_wave ?? 0,
          firstNotifiedAt: Date.parse(row.first_notified_at),
          ackedAt: null,
          expiresAt: Date.parse(row.expires_at),
        },
        Date.now(),
        status.ackWindowMs,
      )
      if (next === null) continue
      const result = await notifyRealtimeWave({ requestId: row.id, requestCell: row.cell, wave: next })
      if (result.live) escalated++
    }
    return json({ live: true, checked: rows.length, escalated })
  }

  if (!isSameOrigin(request)) return json({ error: "Cross-origin request rejected" }, 403)
  const auth = await getAuthContext().catch(() => null)
  if (!auth) return json({ error: "Sign in as an enrolled Hero." }, 401)

  if (body.action === "heartbeat") {
    const now = new Date().toISOString()
    const withColumn = await heroServerRest(
      `hero_availability?auth_user_id=eq.${encodeURIComponent(auth.user.id)}&paused=eq.false`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ last_heartbeat_at: now, updated_at: now }),
      },
    ).catch(() => null)
    if (withColumn?.ok) {
      const rows = (await withColumn.json()) as unknown[]
      return json({ heartbeat: rows.length > 0, stored: "last_heartbeat_at", expiresInMs: HEARTBEAT_TTL_MS })
    }
    // Migration not applied yet: updated_at is the presence fallback.
    const fallback = await heroServerRest(
      `hero_availability?auth_user_id=eq.${encodeURIComponent(auth.user.id)}&paused=eq.false`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ updated_at: now }),
      },
    ).catch(() => null)
    if (!fallback?.ok) return json({ error: "Could not record presence. Go available first." }, 503)
    const rows = (await fallback.json()) as unknown[]
    return json({ heartbeat: rows.length > 0, stored: "updated_at-fallback", expiresInMs: HEARTBEAT_TTL_MS })
  }

  if (body.action === "decline") {
    if (!status.live) return json({ error: status.reason, live: false }, 503)
    if (typeof body.requestId !== "string") return json({ error: "Request ID is missing." }, 400)
    const now = new Date().toISOString()
    const delivery = await heroServerRest(
      "hero_alert_deliveries?on_conflict=request_id,hero_id,channel",
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({ request_id: body.requestId, hero_id: auth.user.id, wave: 0, channel: "realtime", status: "declined", acked_at: now }),
      },
    ).catch(() => null)
    if (!delivery?.ok) return json({ error: "Could not record your decline. You can also pause availability." }, 503)
    return json({ declined: true, note: "Declined. Other nearby Heroes can still be alerted; 911 stays primary." })
  }

  if (body.action === "ack") {
    if (!status.live) return json({ error: status.reason, live: false }, 503)
    if (typeof body.requestId !== "string") return json({ error: "Request ID is missing." }, 400)
    const now = new Date().toISOString()
    const delivery = await heroServerRest(
      `hero_alert_deliveries?request_id=eq.${encodeURIComponent(body.requestId)}&hero_id=eq.${encodeURIComponent(auth.user.id)}`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status: "acked", acked_at: now }),
      },
    ).catch(() => null)
    if (!delivery?.ok) return json({ error: "Delivery receipts are not available yet (migration pending)." }, 503)
    const rows = (await delivery.json()) as unknown[]
    if (rows.length === 0) return json({ error: "You were not notified for that request." }, 403)
    return json({ acked: true, note: "Acknowledged. Accept the request in Hero availability to receive the requester's shared handoff; keep 911 primary." })
  }

  return json({ error: "Unknown action." }, 400)
}
