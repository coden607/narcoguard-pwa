# What works, and what still needs a person, a device, or a credential

Checked against the repository on 2026-12-23. Names below are environment variables. Do not put secret values in this file.

## Working without extra credentials

- Step-by-step naloxone and CPR guides at `/ar`, including the second-dose timer and compression beat. The camera is an optional local preview. It is not recorded, and it is not augmented-reality tracking.
- Practice lessons on the same page. Progress stays in this browser. The graded Hero test is `/hero-signup` and is scored on the server when `HERO_CERT_SECRET` is set.
- Find-help search uses public SAMHSA and OpenStreetMap directories. Call 911, 988, and 211 stay available when a search has no listing.
- Phone pulse and breathing estimates, and standard Bluetooth heart-rate or pulse-oximeter readings, stay on screen. They are not overdose detection and they are not stored.

## Needs hardware or a credential before it can do more

| Capability | What is implemented | What is still required |
| --- | --- | --- |
| Wearable vitals | `GET /api/vitals` and `POST /api/vitals` refuse to invent readings. The dashboard says there is no live sensor. | A verified ingest provider, plus `NG_WATCH_API_KEY` and `NG_WATCH_ENDPOINT` for that provider. No NG watch has shipped. |
| Watch owner lock | Pairing code exists and safety actions are not gated. | `WATCH_REGISTRY_PRIVATE_JWK`, `SUPABASE_SERVICE_ROLE_KEY`, and a real watch. |
| Contact texts | The contacts screen can store consented contacts and show manual call links. | A texting and number-verification provider (no provider is configured), plus `CONTACT_ALERTS_SECRET`, after consent, delivery, and opt-out review. Texts stay off until a provider is wired. |
| Nearby Hero requests + real-time alerts | Live in production since Steve approved launch on 2026-12-23 (`HERO_ALERTS_ENABLED=true`, `HERO_REALTIME_ENABLED=true`). 911 confirmation is required first; matching uses a coarse ~5 km cell; exact location is opt-in only, sealed, revealed only to the accepting Hero, wiped on complete/cancel. Real alerts reach only opted-in, currently-available, emergency-ready Heroes at the `steve-approved` verification level (default, strictest practical). Heroes can accept or decline. This is not dispatch, not a medical service, and coverage may be zero nearby. | Heroes must enroll, certify at 100%, be Steve-approved, go available, and (for wake-up push) install the PWA and enable notifications. Escalation ring-widening needs a cron caller with `HERO_ESCALATION_SECRET`. |
| Optional account backup | End-to-end encrypted in the browser. Sessions last 30 days via an httpOnly refresh cookie. | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and for Google sign-in `AUTH_GOOGLE_ID` plus `AUTH_GOOGLE_SECRET`. Set `AUTH_URL=https://www.narcoguard.app`. Apple sign-in stays hidden until `AUTH_APPLE_ENABLED=true` and `AUTH_APPLE_ID` / `AUTH_APPLE_SECRET` are set. Emergency features do not require an account. |
| Angel AI | Relays a chat after in-page consent. | One of `MOONSHOT_API_KEY` or `KIMI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, or the Vercel AI Gateway. Retention terms for Moonshot stay unverified until checked. |

Virtual-reality training is not part of this app. A local class is the right place for hands-on CPR and naloxone practice.
