# Hero network launch plan (design)

> **Status update (Dec 13, 2026):** the real-time dispatch path described
> below was built and merged (PR #388: presence heartbeat, ring escalation,
> delivery receipts, simulated-incident harness) with its own flag
> `HERO_REALTIME_ENABLED` **off** pending Steve's privacy/safety review and
> hero verification-level decision (default: Steve-approved). The hero
> migrations, including the realtime migration, are applied. Hero signup,
> certification, enrollment and availability are live; real-time alerting is
> not. Note: production `HERO_ALERTS_ENABLED` (the earlier nearby-requests
> switch) was found already on and is flagged for Steve to confirm or switch
> off. Where this plan and the merged implementation differ, the
> implementation and the flag-off gate govern.

Steve's direction (Dec 5, 2026): the whole hero network can be real, so help
can respond quicker than official responders and save lives. Guardrails:
911 is always called in parallel and never waited on; heroes supplement,
never replace, professional responders; emergency-only consented rough-area
location; verified heroes only; no SMS (Twilio is gone — web push or
equivalent, delivery tested); privacy/safety review before going live;
never presented as dispatch or a medical service.

## What is already built (verified Dec 5 — no redesign needed)

- **Request lifecycle** (`lib/hero-alerts.ts`, `app/api/heroes/alerts/route.ts`):
  `prepareRequest` refuses unless `called911 === true`. Only a coarse ~5 km
  cell is stored, never exact coordinates. Requests expire after 30 minutes;
  at most 5 heroes per request; accept / en-route / arrive / complete /
  release with status checks; cancel wipes the handoff.
- **Matching**: `matchHeroes` / `visibleRequests`. Emergency requests match
  only heroes who are emergency-ready *and* attest they carry naloxone.
- **Push delivery** (`lib/hero-push.ts`): VAPID-gated `sendEmptyWebPush`;
  the service worker shows a generic notification ("A nearby help request
  ... may be available. Open NarcoGuard to review it.") — no identity, no
  diagnosis — and opens `/help` on tap. Dead endpoints are pruned on
  404/410. No SMS anywhere.
- **Location/contact handoff**: sealed with `HERO_CERT_SECRET`, revealed only
  to the hero who accepts, wiped on complete/cancel.
- **Hero enrollment**: 100% certification test, server-scored; on-call
  readiness attestations; availability capped at 8 hours, pausable.
- **Requester UI**: `/help` hero-help-request has an emergency mode — a
  "This is an emergency" checkbox, a "I have called 911" confirmation, and
  explicit exact-location consent are all required before sending.
- **Hero UI**: availability panel to go on-call, see visible requests, accept,
  and run the lifecycle.
- **Schema**: the hero migrations are applied in the new Supabase project
  `wbmnmtincnbcvwofgnyq` (verified Dec 5) — `hero_requests`,
  `hero_availability`, `hero_certifications`, readiness columns all exist.

## What is missing (the launch checklist)

1. **Push-subscription storage.** Migrations
   `20261011023000_hero_push_lifecycle` and
   `20261012031500_community_resource_watch` are NOT applied in production —
   they create `hero_push_subscriptions` / `user_push_subscriptions`.
   Blocked on PR #368 (schema fix: `public.hero_server_authorized()`).
   Until they are applied, `notifyMatchingHeroes` finds no subscriptions and
   no push goes out (it fails silent, it does not crash).
2. **Vercel config.** `HERO_ALERTS_ENABLED=true` (off today) plus
   `HERO_VAPID_PRIVATE_JWK`, `HERO_VAPID_PUBLIC_KEY`, `HERO_VAPID_SUBJECT`,
   `HERO_CERT_SECRET`, `HERO_DB_API_KEY`. Verify which are set; the secrets
   are an owner action.
3. **Safety + privacy review (human, Steve).** The review gate the code and
   `docs/capability-boundaries.md` require before going live. Covers hero
   verification, location handling, no tracking outside emergencies, consent,
   abuse/misuse, and liability framing. An agent prepares it; a human approves
   it. It is not an agent sign-off.
4. **End-to-end delivery test.** Enrolled test hero + test requester on real
   devices: push arrives, accept flow works, location handoff decrypts for
   the accepting hero only, cancel wipes. iOS note: web push needs the PWA
   installed to the home screen (iOS 16.4+); heroes on iPhone must install it.
5. **Emergency-flow entry point (UX gap).** The emergency modal has no hero
   option; the request UI lives on `/help`. Propose: after the 911 step in the
   emergency flow, offer "also alert nearby Heroes" — never before 911, never
   instead of it.

## Launch sequence (PRs)

- **P1**: merge #368, then apply the 2 pending migrations to
  `wbmnmtincnbcvwofgnyq`.
- **P2**: config — set the Vercel vars (owner action for secrets); keep
  `HERO_ALERTS_ENABLED=false` until the review passes.
- **P3**: safety/privacy review (human) — recorded decision.
- **P4**: delivery test on preview + production smoke (test hero + test request).
- **P5**: emergency-flow entry point UI (small PR, after the review).
- **P6**: flip `HERO_ALERTS_ENABLED=true` in production (owner action) +
  live monitoring.

## Non-negotiables

- 911 first, always — enforced in code (`prepareRequest` refuses otherwise)
  and in UI copy.
- Rough-area location only; exact location only with explicit per-emergency
  consent, sealed, wiped after.
- Verified heroes only (100% certificate); opt-in availability, capped,
  pausable, revocable.
- No SMS; push only; generic alert text.
- Never presented as dispatch or a medical service; never guarantee a hero
  will come.
- No tracking outside emergencies; no location stored beyond the 30-minute
  request plus 24-hour cleanup.
