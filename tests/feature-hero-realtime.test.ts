import { strict as assert } from "node:assert"
import { test } from "node:test"
import {
  HEARTBEAT_TTL_MS,
  ackWindowMs,
  canTransitionDelivery,
  matchRealtimeHeroes,
  meetsVerification,
  nextEscalation,
  presenceFresh,
  realtimeStatus,
  requiredVerification,
  ringCells,
  simulateIncident,
  syntheticHeroes,
  waveRing,
} from "../lib/hero-realtime"

const NOW = 1_800_000_000_000
const CELL = "842:-1519"
const FULL_ENV = {
  HERO_ALERTS_ENABLED: "true",
  SUPABASE_URL: "u",
  SUPABASE_ANON_KEY: "a",
  HERO_DB_API_KEY: "s",
  HERO_CERT_SECRET: "h",
}

test("real-time alerts are OFF by default and need both flags plus config", () => {
  assert.equal(realtimeStatus({}).live, false)
  assert.equal(realtimeStatus(FULL_ENV).live, false, "alerts on alone is not realtime on")
  assert.equal(realtimeStatus({ HERO_REALTIME_ENABLED: "true" }).live, false, "realtime switch alone is not enough")
  assert.equal(realtimeStatus({ ...FULL_ENV, HERO_REALTIME_ENABLED: "yes" }).live, false)
  assert.equal(realtimeStatus({ ...FULL_ENV, HERO_REALTIME_ENABLED: "true" }).live, true)
  assert.match(realtimeStatus({}).reason, /launch after safety review/)
})

test("verification defaults to steve-approved and invalid values stay strict", () => {
  assert.equal(requiredVerification({}), "steve-approved")
  assert.equal(requiredVerification({ HERO_VERIFICATION_REQUIRED: "bogus" }), "steve-approved")
  assert.equal(requiredVerification({ HERO_VERIFICATION_REQUIRED: "id-verified" }), "id-verified")
  assert.equal(requiredVerification({ HERO_VERIFICATION_REQUIRED: "self-attested" }), "self-attested")
  assert.equal(meetsVerification(null, "steve-approved"), false, "no record is only self-attested")
  assert.equal(meetsVerification(null, "self-attested"), true)
  assert.equal(meetsVerification("id-verified", "steve-approved"), true)
  assert.equal(meetsVerification("steve-approved", "id-verified"), false)
})

test("ack window defaults to 45s and clamps to 15-300s", () => {
  assert.equal(ackWindowMs({}), 45_000)
  assert.equal(ackWindowMs({ HERO_ACK_WINDOW_SECONDS: "60" }), 60_000)
  assert.equal(ackWindowMs({ HERO_ACK_WINDOW_SECONDS: "1" }), 15_000)
  assert.equal(ackWindowMs({ HERO_ACK_WINDOW_SECONDS: "9999" }), 300_000)
  assert.equal(ackWindowMs({ HERO_ACK_WINDOW_SECONDS: "x" }), 45_000)
})

test("presence auto-expires after the heartbeat TTL", () => {
  assert.equal(presenceFresh(NOW, NOW), true)
  assert.equal(presenceFresh(NOW - HEARTBEAT_TTL_MS, NOW), true)
  assert.equal(presenceFresh(NOW - HEARTBEAT_TTL_MS - 1, NOW), false)
  assert.equal(presenceFresh(null, NOW), false)
  assert.equal(presenceFresh(NOW + 60_000, NOW), false, "future heartbeats do not count")
})

test("rings widen 3x3 -> 5x5 -> 7x7 by wave", () => {
  assert.equal(ringCells({ la: 842, lo: -1519 }, waveRing(0)).length, 9)
  assert.equal(ringCells({ la: 842, lo: -1519 }, waveRing(1)).length, 25)
  assert.equal(ringCells({ la: 842, lo: -1519 }, waveRing(2)).length, 49)
  assert.equal(waveRing(99), 3)
})

test("wave 0 matches only verified, present, opted-in nearby Heroes", () => {
  const heroes = syntheticHeroes(CELL, NOW)
  const matched = matchRealtimeHeroes({ requestCell: CELL, heroes, wave: 0, required: "steve-approved", now: NOW })
  assert.deepEqual(matched.map((h) => h.heroId), ["sim-near-1", "sim-near-2"])
})

test("escalation waves reach farther Heroes and never re-notify", () => {
  const heroes = syntheticHeroes(CELL, NOW)
  const wave1 = matchRealtimeHeroes({
    requestCell: CELL, heroes, wave: 1, required: "steve-approved",
    alreadyNotified: new Set(["sim-near-1", "sim-near-2"]), now: NOW,
  })
  assert.deepEqual(wave1.map((h) => h.heroId), ["sim-mid-1"])
  const wave2 = matchRealtimeHeroes({
    requestCell: CELL, heroes, wave: 2, required: "steve-approved",
    alreadyNotified: new Set(["sim-near-1", "sim-near-2", "sim-mid-1"]), now: NOW,
  })
  assert.deepEqual(wave2.map((h) => h.heroId), ["sim-far-1"])
})

test("self-attested requirement admits the unverified Hero; strict does not", () => {
  const heroes = syntheticHeroes(CELL, NOW)
  const relaxed = matchRealtimeHeroes({ requestCell: CELL, heroes, wave: 0, required: "self-attested", now: NOW })
  assert.ok(relaxed.some((h) => h.heroId === "sim-unverified"))
  assert.ok(!relaxed.some((h) => h.heroId === "sim-stale-presence"), "stale presence never matches")
  assert.ok(!relaxed.some((h) => h.heroId === "sim-paused"), "paused never matches")
})

test("delivery receipt transitions are one-way", () => {
  assert.equal(canTransitionDelivery("queued", "sent"), true)
  assert.equal(canTransitionDelivery("sent", "delivered"), true)
  assert.equal(canTransitionDelivery("delivered", "acked"), true)
  assert.equal(canTransitionDelivery("acked", "sent"), false)
  assert.equal(canTransitionDelivery("failed", "acked"), false)
  assert.equal(canTransitionDelivery("queued", "acked"), false)
})

test("escalation is due only after the ack window, and ack/expiry/max-wave stop it", () => {
  const state = { wave: 0, firstNotifiedAt: NOW, ackedAt: null, expiresAt: NOW + 1_800_000 }
  assert.equal(nextEscalation(state, NOW + 44_000), null)
  assert.equal(nextEscalation(state, NOW + 45_000), 1)
  assert.equal(nextEscalation({ ...state, wave: 1 }, NOW + 90_000), 2)
  assert.equal(nextEscalation({ ...state, wave: 2 }, NOW + 500_000), null)
  assert.equal(nextEscalation({ ...state, ackedAt: NOW + 1_000 }, NOW + 500_000), null)
  assert.equal(nextEscalation(state, NOW + 1_800_000), null)
})

test("simulation refuses without 911 and alerts nobody", async () => {
  const result = await simulateIncident({
    called911: false, requestCell: CELL, heroes: syntheticHeroes(CELL, NOW), now: NOW,
  })
  assert.equal(result.ok, false)
  assert.match(result.error ?? "", /Call 911 first/)
  assert.deepEqual(result.notifiedHeroIds, [])
})

test("simulation: near ack stops escalation, latency is measured", async () => {
  const result = await simulateIncident({
    called911: true, requestCell: CELL, heroes: syntheticHeroes(CELL, NOW), now: NOW,
    channelLatencyMs: 250, ack: { heroId: "sim-near-1", afterMs: 5_000 },
  })
  assert.equal(result.ok, true)
  assert.equal(result.ackedBy, "sim-near-1")
  assert.equal(result.triggerToFirstDeliveryMs, 250)
  assert.equal(result.wavesRun, 1)
  assert.deepEqual(result.notifiedHeroIds, ["sim-near-1", "sim-near-2"])
})

test("simulation: no ack escalates through all rings", async () => {
  const result = await simulateIncident({
    called911: true, requestCell: CELL, heroes: syntheticHeroes(CELL, NOW), now: NOW,
    channelLatencyMs: 250, ack: null,
  })
  assert.equal(result.ackedBy, null)
  assert.equal(result.wavesRun, 3)
  assert.deepEqual(
    [...result.notifiedHeroIds].sort(),
    ["sim-far-1", "sim-mid-1", "sim-near-1", "sim-near-2"],
  )
  const escalations = result.events.filter((e) => e.type === "escalated")
  assert.deepEqual(escalations.map((e) => e.atMs), [45_000, 90_000])
})

test("simulation compute path (match + waves) runs in well under a second", async () => {
  const heroes = syntheticHeroes(CELL, NOW)
  const started = performance.now()
  for (let i = 0; i < 100; i++) {
    await simulateIncident({ called911: true, requestCell: CELL, heroes, now: NOW, ack: null })
  }
  const perRunMs = (performance.now() - started) / 100
  assert.ok(perRunMs < 50, `expected <50ms per simulated incident, got ${perRunMs.toFixed(2)}ms`)
})

test("emergency requests are coarse-only by default; exact location is opt-in", async () => {
  const { readFileSync } = await import("node:fs")
  const route = readFileSync("app/api/heroes/alerts/route.ts", "utf8")
  assert.doesNotMatch(route, /emergency" && !shareExact/)
  assert.match(route, /Exact location is opt-in only/)
  const ui = readFileSync("components/hero/hero-help-request.tsx", "utf8")
  assert.doesNotMatch(ui, /emergency && \(!called911 \|\| !shareExact\)/)
})

test("heroes can decline a real-time request", async () => {
  const { readFileSync } = await import("node:fs")
  const route = readFileSync("app/api/heroes/realtime/route.ts", "utf8")
  assert.match(route, /body\.action === "decline"/)
  assert.match(route, /status: "declined"/)
  const panel = readFileSync("components/hero/hero-availability-panel.tsx", "utf8")
  assert.match(panel, />Decline</)
})
