# Real-time Hero network — architecture and launch gates

Status: **built, flag OFF for real emergencies.** Hero signup, certification,
enrollment and on-call readiness work now and do not depend on this flag.
Real-time emergency alerting turns on only after Steve's safety/privacy
review. Heroes supplement 911; they never replace it. This is not a dispatch
system, not a medical device, and it does not detect overdoses.

## What already existed (main)

- Certification-gated enrollment (`/hero-signup`, `app/api/heroes`,
  `app/api/heroes/test`): 100% on a random 12-question test, signed
  certificate, naloxone attestation, on-call readiness toggle.
- Nearby requests (`app/api/heroes/alerts`, `lib/hero-alerts.ts`): 911-first
  emergency request, coarse ~5 km cell matching (3x3), sealed exact-location
  handoff to the accepted Hero only, generic Web Push, accept/en-route/
  arrived/complete/release lifecycle, availability capped at 8 hours.
- Push subscriptions (`app/api/heroes/push`, VAPID) and the launch plan in
  PR #379.

## What this change adds

1. **Signup works now, honestly labelled.** The hero page states plainly
   that real-time alerts launch after safety review. Sign-in links now carry
   `?next=/hero-signup` so a new account returns to enrollment instead of
   landing on `/account`.
2. **Real-time matching core** (`lib/hero-realtime.ts`, pure + tested):
   verification levels, presence heartbeat expiry, ring escalation
   (wave 0 = 3x3 cells, wave 1 = 5x5, wave 2 = 7x7), delivery-receipt
   state machine, ack-window escalation decisions, and a simulated-incident
   harness with synthetic Heroes and a virtual clock.
3. **Server notify path** (`lib/hero-realtime-server.ts`): on an emergency
   trigger (911 already confirmed, never delayed), matches verified,
   present, opted-in, emergency-ready Heroes, sends generic Web Push,
   records delivery receipts, stamps escalation bookkeeping. Re-checks the
   flag on every call; flag off sends nothing.
4. **Control API** (`app/api/heroes/realtime`): status, presence heartbeat
   (timestamp only, no location), ack, synthetic simulation, and a
   cron-secret escalation sweep that widens the ring when the ack window
   passes with no ack.
5. **Presence heartbeat client**: while available, the availability panel
   beats every 30 s; presence auto-expires server-side after 120 s, so a
   closed app stops counting as currently available. No tracking, no
   location history.
6. **Migration** `20261213010000_hero_realtime.sql` (in this PR, **not
   applied**): `hero_verifications`, `hero_alert_deliveries` (receipts/ack,
   cascade-deleted with the request), `hero_availability.last_heartbeat_at`,
   escalation columns on `hero_requests`, RLS (owner-select + server key),
   and Supabase Realtime publication for delivery rows so a Hero's own
   session can receive their alerts in-app. Push remains the wake-up
   channel; there is no SMS.

## Safety gates

- `HERO_REALTIME_ENABLED` unset/false (default) = no real alerts, whatever
  else is configured. It also requires the existing `HERO_ALERTS_ENABLED`
  stack to be live.
- 911 first/in parallel: triggers without `called911` are refused in the
  existing request path and in the simulation harness.
- Verified, opted-in Heroes only: `HERO_VERIFICATION_REQUIRED` defaults to
  `steve-approved` (strict). No verification row = self-attested only.
  **Steve still needs to choose**: self-attested vs Steve-approved vs
  ID-verified, and how approvals get recorded.
- Coarse cells only for matching; exact location stays sealed and is shared
  only with the accepted Hero after requester consent (existing handoff).
  Incident rows purge with the request after expiry.
- Generic push text; nothing about the requester on a lock screen.

## Remaining gates before live

1. Steve's privacy/safety review of this PR (guard-protected emergency/data
   paths) and the verification-level decision.
2. Merge + apply migrations in order: #368's corrected push migrations,
   then `20261213010000_hero_realtime.sql`, against Supabase
   `wbmnmtincnbcvwofgnyq`. Nothing in this PR applies them.
3. Vercel env: `HERO_ESCALATION_SECRET`, a cron caller hitting
   `POST /api/heroes/realtime {action:"escalate"}` about every 15-30 s,
   and only then `HERO_REALTIME_ENABLED=true`.
4. End-to-end delivery test with test Heroes on real devices (push receipt
   timing is device/network dependent; the simulation's channel latency is
   an assumption, labelled as such).
5. Record Steve-approved verifications for the first Heroes, or lower the
   requirement deliberately.

## Overlap notes

- PR #387 (directory) touches `app/help/page.tsx` + curated resources; this
  PR does not.
- Geolocation-privacy work owns location handling in hero panels; this PR
  adds no location code there — the heartbeat sends no location and matching
  stays coarse-cell-only.
- Auth verification is a sibling workstream; this PR only fixes the
  sign-in return destination for hero signup.

## Dec 28, 2026 update — live, escalation, approvals, auth mail
- Realtime is ON in production (steve-approved). Earlier flag-OFF text above is history.
- Escalation ring-widening no longer needs a paid cron: status polling
  (Hero panel / waiting screen, every 15s) opportunistically runs the sweep
  server-side (throttled 15s/instance, no secret exposed); the
  HERO_ESCALATION_SECRET sweep remains for an external caller.
- Owner approval flow: signed-in owner (HERO_ADMIN_EMAILS, default
  coden607@gmail.com) sees enrolled Heroes on /hero-signup and approves/revokes.
  Nobody else can approve; approval is never automatic.
- Auth mail: Supabase built-in mail caps at 2 emails/hour total. Custom SMTP
  (Steve's credentials in Supabase dashboard → Authentication → SMTP) is the
  fix to scale signup/reset; the app already surfaces rate-limit honestly and
  never promises an unsent email. Do not disable email confirmation to bypass.
- iPhone push requires the installed PWA (Share → Add to Home Screen), then
  Enable request notifications in Hero availability.
