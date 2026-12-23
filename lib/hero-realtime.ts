import { alertsStatus, cellKey, parseCellKey, type Cell } from "@/lib/hero-alerts"

// Real-time Hero alerting primitives (pure, testable).
//
// Safety posture, in code:
// - Real-emergency realtime alerting is OFF unless HERO_REALTIME_ENABLED=true
//   AND the existing hero-alerts dependencies are configured. Signup,
//   certification, enrollment and on-call readiness do NOT depend on this flag.
// - 911 is always first/in parallel: a trigger without called911 is refused.
// - Matching uses coarse ~5 km cells only. No exact location, no tracking,
//   no location history: presence is a heartbeat timestamp that expires.
// - Only opted-in, currently-available, emergency-ready Heroes who meet the
//   configured verification level are matched. Default verification level is
//   "steve-approved" (strict) until Steve chooses otherwise.

export const HERO_VERIFICATION_LEVELS = ["self-attested", "steve-approved", "id-verified"] as const
export type HeroVerificationLevel = (typeof HERO_VERIFICATION_LEVELS)[number]

const LEVEL_RANK: Record<HeroVerificationLevel, number> = {
  "self-attested": 1,
  "steve-approved": 2,
  "id-verified": 3,
}

export function isVerificationLevel(value: unknown): value is HeroVerificationLevel {
  return typeof value === "string" && (HERO_VERIFICATION_LEVELS as readonly string[]).includes(value)
}

/** Required level for receiving real alerts. Unset/invalid => strict default. */
export function requiredVerification(env: Record<string, string | undefined>): HeroVerificationLevel {
  return isVerificationLevel(env.HERO_VERIFICATION_REQUIRED) ? env.HERO_VERIFICATION_REQUIRED : "steve-approved"
}

export function meetsVerification(
  heroLevel: HeroVerificationLevel | null | undefined,
  required: HeroVerificationLevel,
): boolean {
  // No verification record counts only as self-attested (enrollment attestation).
  const rank = heroLevel ? LEVEL_RANK[heroLevel] : LEVEL_RANK["self-attested"]
  return rank >= LEVEL_RANK[required]
}

export type RealtimeStatus = { live: boolean; reason: string; verificationRequired: HeroVerificationLevel; ackWindowMs: number }

export const DEFAULT_ACK_WINDOW_MS = 45_000
export const HEARTBEAT_INTERVAL_MS = 30_000
export const HEARTBEAT_TTL_MS = 120_000
export const MAX_ESCALATION_WAVE = 2
export const MAX_HEROES_PER_WAVE = 5

export function ackWindowMs(env: Record<string, string | undefined>): number {
  const seconds = Number(env.HERO_ACK_WINDOW_SECONDS)
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_ACK_WINDOW_MS
  return Math.min(300, Math.max(15, Math.round(seconds))) * 1000
}

export function realtimeStatus(env: Record<string, string | undefined>): RealtimeStatus {
  const base = { verificationRequired: requiredVerification(env), ackWindowMs: ackWindowMs(env) }
  if (env.HERO_REALTIME_ENABLED !== "true") {
    return {
      ...base,
      live: false,
      reason: "Real-time Hero alerts launch after safety review. Sign up and train now; heroes supplement 911 and never replace it.",
    }
  }
  const alerts = alertsStatus(env)
  if (!alerts.live) return { ...base, live: false, reason: alerts.reason }
  return { ...base, live: true, reason: "Real-time Hero alerts are live for verified, opted-in Heroes." }
}

/** Presence is fresh only while heartbeats keep arriving; it auto-expires. */
export const presenceFresh = (lastHeartbeatAt: number | null | undefined, now = Date.now()) =>
  typeof lastHeartbeatAt === "number" && Number.isFinite(lastHeartbeatAt) && now - lastHeartbeatAt <= HEARTBEAT_TTL_MS && lastHeartbeatAt <= now

/** Cells within Chebyshev radius `ring` of the origin (ring 1 = 3x3, 2 = 5x5, 3 = 7x7). */
export function ringCells(origin: Cell, ring: number): string[] {
  const radius = Math.max(0, Math.min(3, Math.floor(ring)))
  const keys: string[] = []
  for (let dLa = -radius; dLa <= radius; dLa++) {
    for (let dLo = -radius; dLo <= radius; dLo++) keys.push(cellKey({ la: origin.la + dLa, lo: origin.lo + dLo }))
  }
  return keys
}

/** Escalation wave -> ring radius: wave 0 nearby, wave 1 wider, wave 2 widest. */
export const waveRing = (wave: number) => Math.min(3, Math.max(1, Math.floor(wave) + 1))

export interface RealtimeHero {
  heroId: string
  cell: string
  availableUntil: number
  paused: boolean
  emergencyReady: boolean
  naloxoneOnCall: boolean
  certificateExpiresAt: number
  lastHeartbeatAt: number | null
  verification: HeroVerificationLevel | null
}

export function matchRealtimeHeroes(input: {
  requestCell: string
  heroes: readonly RealtimeHero[]
  wave: number
  required: HeroVerificationLevel
  alreadyNotified?: ReadonlySet<string>
  now?: number
}): RealtimeHero[] {
  const now = input.now ?? Date.now()
  const origin = parseCellKey(input.requestCell)
  if (!origin) return []
  const near = new Set(ringCells(origin, waveRing(input.wave)))
  const distance = (key: string) => {
    const cell = parseCellKey(key)
    return cell ? Math.max(Math.abs(cell.la - origin.la), Math.abs(cell.lo - origin.lo)) : 99
  }
  return input.heroes
    .filter((hero) =>
      near.has(hero.cell) &&
      !hero.paused &&
      hero.availableUntil > now &&
      hero.certificateExpiresAt > now &&
      hero.emergencyReady &&
      hero.naloxoneOnCall &&
      presenceFresh(hero.lastHeartbeatAt, now) &&
      meetsVerification(hero.verification, input.required) &&
      !(input.alreadyNotified?.has(hero.heroId)),
    )
    .sort((a, b) => distance(a.cell) - distance(b.cell))
    .slice(0, MAX_HEROES_PER_WAVE)
}

export const DELIVERY_STATUSES = ["queued", "sent", "delivered", "failed", "acked", "declined"] as const
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number]

const TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  queued: ["sent", "failed", "declined"],
  sent: ["delivered", "failed", "acked", "declined"],
  delivered: ["acked", "declined"],
  failed: [],
  acked: [],
  declined: [],
}

export const canTransitionDelivery = (from: DeliveryStatus, to: DeliveryStatus) => TRANSITIONS[from].includes(to)

export interface EscalationState {
  wave: number
  firstNotifiedAt: number
  ackedAt: number | null
  expiresAt: number
}

/** Next escalation wave due at `now`, or null (acked, expired, max wave, or not yet due). */
export function nextEscalation(state: EscalationState, now: number, windowMs = DEFAULT_ACK_WINDOW_MS): number | null {
  if (state.ackedAt !== null || now >= state.expiresAt) return null
  if (state.wave >= MAX_ESCALATION_WAVE) return null
  const dueAt = state.firstNotifiedAt + (state.wave + 1) * windowMs
  return now >= dueAt ? state.wave + 1 : null
}

export interface SimulatedEvent {
  atMs: number
  type: "trigger" | "wave" | "delivered" | "ack" | "escalated" | "expired-no-ack"
  wave?: number
  heroIds?: string[]
}

export interface SimulationResult {
  ok: boolean
  error?: string
  simulated: true
  events: SimulatedEvent[]
  notifiedHeroIds: string[]
  ackedBy: string | null
  /** Virtual ms from trigger to first delivery receipt (simulated channel latency). */
  triggerToFirstDeliveryMs: number | null
  wavesRun: number
}

/**
 * Simulated-incident harness. Synthetic heroes only, an injected virtual
 * clock, and a fake notifier — it can never alert a real person. Used by
 * tests and the /api/heroes/realtime simulate action to measure the
 * trigger -> match -> notify -> ack/escalate path honestly.
 */
export async function simulateIncident(input: {
  called911: unknown
  requestCell: string
  heroes: readonly RealtimeHero[]
  required?: HeroVerificationLevel
  ackWindowMs?: number
  /** Simulated per-notification channel latency in virtual ms. */
  channelLatencyMs?: number
  /** Hero who acks, and after how many virtual ms from their delivery. */
  ack?: { heroId: string; afterMs: number } | null
  requestTtlMs?: number
  now?: number
}): Promise<SimulationResult> {
  const start = input.now ?? Date.now()
  const windowMs = input.ackWindowMs ?? DEFAULT_ACK_WINDOW_MS
  const latency = Math.max(0, input.channelLatencyMs ?? 250)
  const expiresAt = start + (input.requestTtlMs ?? 30 * 60_000)
  const events: SimulatedEvent[] = []
  if (input.called911 !== true) {
    return { ok: false, error: "Call 911 first. Heroes add help while EMS is coming; they never replace 911.", simulated: true, events, notifiedHeroIds: [], ackedBy: null, triggerToFirstDeliveryMs: null, wavesRun: 0 }
  }
  events.push({ atMs: 0, type: "trigger" })
  const notified = new Set<string>()
  let firstDeliveryMs: number | null = null
  let ackedBy: string | null = null
  let wave = 0
  for (; wave <= MAX_ESCALATION_WAVE; wave++) {
    const waveAt = wave * windowMs
    if (start + waveAt >= expiresAt) break
    const matched = matchRealtimeHeroes({
      requestCell: input.requestCell,
      heroes: input.heroes,
      wave,
      required: input.required ?? "steve-approved",
      alreadyNotified: notified,
      now: start + waveAt,
    })
    for (const hero of matched) notified.add(hero.heroId)
    events.push({ atMs: waveAt, type: wave === 0 ? "wave" : "escalated", wave, heroIds: matched.map((h) => h.heroId) })
    if (matched.length > 0) {
      const deliveredAt = waveAt + latency
      events.push({ atMs: deliveredAt, type: "delivered", wave, heroIds: matched.map((h) => h.heroId) })
      if (firstDeliveryMs === null) firstDeliveryMs = deliveredAt
      if (input.ack && matched.some((h) => h.heroId === input.ack!.heroId)) {
        const ackAt = deliveredAt + Math.max(0, input.ack.afterMs)
        // An ack inside the window stops escalation; a late ack still counts
        // as the responder but only after the next wave already fired.
        if (ackAt <= (wave + 1) * windowMs || wave === MAX_ESCALATION_WAVE) {
          events.push({ atMs: ackAt, type: "ack", wave, heroIds: [input.ack.heroId] })
          ackedBy = input.ack.heroId
          wave++
          break
        }
      }
    }
  }
  if (!ackedBy) events.push({ atMs: Math.min(expiresAt - start, (MAX_ESCALATION_WAVE + 1) * windowMs), type: "expired-no-ack" })
  return {
    ok: true,
    simulated: true,
    events,
    notifiedHeroIds: [...notified],
    ackedBy,
    triggerToFirstDeliveryMs: firstDeliveryMs,
    wavesRun: Math.min(wave, MAX_ESCALATION_WAVE + 1),
  }
}

/** Deterministic synthetic heroes around a cell, for simulation only. */
export function syntheticHeroes(requestCell: string, now = Date.now()): RealtimeHero[] {
  const origin = parseCellKey(requestCell) ?? { la: 842, lo: -1519 }
  const make = (id: string, dLa: number, dLo: number, extra: Partial<RealtimeHero> = {}): RealtimeHero => ({
    heroId: `sim-${id}`,
    cell: cellKey({ la: origin.la + dLa, lo: origin.lo + dLo }),
    availableUntil: now + 3_600_000,
    paused: false,
    emergencyReady: true,
    naloxoneOnCall: true,
    certificateExpiresAt: now + 365 * 86_400_000,
    lastHeartbeatAt: now,
    verification: "steve-approved",
    ...extra,
  })
  return [
    make("near-1", 0, 0),
    make("near-2", 1, -1),
    make("mid-1", 2, 0),
    make("far-1", 3, 3),
    make("stale-presence", 0, 1, { lastHeartbeatAt: now - HEARTBEAT_TTL_MS - 1 }),
    make("unverified", 0, -1, { verification: "self-attested" }),
    make("paused", -1, 0, { paused: true }),
  ]
}
