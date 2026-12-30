import { nextEscalation, realtimeStatus } from "@/lib/hero-realtime"
import { notifyRealtimeWave } from "@/lib/hero-realtime-server"
import { heroServerRest } from "@/lib/supabase-auth"

// Ring widening without a paid cron: the secret-gated sweep still exists for
// an external caller, and ordinary status polling (Hero panel every 15s,
// requester waiting screen) opportunistically runs the same sweep at most
// once per 15s per instance. No secret is exposed to clients; the sweep only
// widens rings for already-open, 911-confirmed emergency requests whose ack
// window passed, exactly as the cron path does.
let lastSweepAt = 0
let sweeping = false

export async function escalateDueHeroRequests(): Promise<{ live: boolean; checked: number; escalated: number; reason?: string }> {
  const status = realtimeStatus(process.env)
  if (!status.live) return { live: false, checked: 0, escalated: 0, reason: status.reason }
  const open = await heroServerRest(
    `hero_requests?select=id,cell,status,expires_at,escalation_wave,first_notified_at,ack_deadline_at&kind=eq.emergency&status=eq.open&expires_at=gt.${new Date().toISOString()}`,
  ).catch(() => null)
  if (!open?.ok) return { live: true, checked: 0, escalated: 0, reason: "bookkeeping unavailable" }
  const rows = (await open.json()) as { id: string; cell: string; expires_at: string; escalation_wave: number | null; first_notified_at: string | null }[]
  let escalated = 0
  for (const row of rows) {
    if (!row.first_notified_at) continue
    const next = nextEscalation(
      { wave: row.escalation_wave ?? 0, firstNotifiedAt: Date.parse(row.first_notified_at), ackedAt: null, expiresAt: Date.parse(row.expires_at) },
      Date.now(), status.ackWindowMs,
    )
    if (next === null) continue
    const result = await notifyRealtimeWave({ requestId: row.id, requestCell: row.cell, wave: next })
    if (result.live) escalated++
  }
  return { live: true, checked: rows.length, escalated }
}

export async function maybeEscalateDueHeroRequests(): Promise<void> {
  const now = Date.now()
  if (sweeping || now - lastSweepAt < 15_000) return
  lastSweepAt = now
  sweeping = true
  try { await escalateDueHeroRequests() } catch { /* polling must never fail on sweep */ } finally { sweeping = false }
}
