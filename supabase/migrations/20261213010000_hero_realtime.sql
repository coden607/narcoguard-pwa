-- Real-time Hero network: verification levels, delivery receipts, presence
-- heartbeat, escalation bookkeeping.
--
-- DO NOT APPLY to production (wbmnmtincnbcvwofgnyq) until Steve reviews this
-- PR and approves. Applying the schema does not turn alerts on:
-- HERO_REALTIME_ENABLED stays unset/false until the safety/privacy review.
-- Depends on 20261011014530 (public.hero_server_authorized) and, for the
-- push-subscription table it sits beside, #368's corrected migrations.
--
-- Privacy: coarse ~5 km cells only (existing hero_availability/hero_requests).
-- No exact location, no tracking, no location history. Presence is one
-- heartbeat timestamp that the matcher treats as expired after 120 seconds.
-- Delivery rows cascade-delete with their request, and requests are purged
-- after expiry by the existing cleanup, so incident data does not accumulate.

-- Verification level per Hero. No row = self-attested only (the enrollment
-- naloxone attestation). Real alerts require HERO_VERIFICATION_REQUIRED
-- (default 'steve-approved') until Steve chooses the level.
create table if not exists public.hero_verifications (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  level text not null check (level in ('self-attested', 'steve-approved', 'id-verified')),
  approved_by text,
  approved_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.hero_verifications enable row level security;

drop policy if exists hero_verifications_owner_select on public.hero_verifications;
create policy hero_verifications_owner_select
on public.hero_verifications
for select
to authenticated
using (auth_user_id = (select auth.uid()));

drop policy if exists hero_verifications_server_all on public.hero_verifications;
create policy hero_verifications_server_all
on public.hero_verifications
for all
to anon, authenticated
using (public.hero_server_authorized())
with check (public.hero_server_authorized());

grant select, insert, update, delete on table public.hero_verifications to anon, authenticated;

-- One row per (request, hero, channel): queued -> sent -> delivered/acked,
-- or failed. This is the delivery-receipt and ack record escalation reads.
create table if not exists public.hero_alert_deliveries (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.hero_requests(id) on delete cascade,
  hero_id uuid not null references auth.users(id) on delete cascade,
  wave integer not null default 0 check (wave >= 0 and wave <= 2),
  channel text not null check (channel in ('push', 'realtime')),
  status text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'failed', 'acked')),
  queued_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz,
  acked_at timestamptz,
  failed_at timestamptz,
  unique (request_id, hero_id, channel)
);
create index if not exists hero_alert_deliveries_request_idx
  on public.hero_alert_deliveries (request_id);
create index if not exists hero_alert_deliveries_hero_idx
  on public.hero_alert_deliveries (hero_id, status);
alter table public.hero_alert_deliveries enable row level security;

drop policy if exists hero_alert_deliveries_owner_select on public.hero_alert_deliveries;
create policy hero_alert_deliveries_owner_select
on public.hero_alert_deliveries
for select
to authenticated
using (hero_id = (select auth.uid()));

drop policy if exists hero_alert_deliveries_server_all on public.hero_alert_deliveries;
create policy hero_alert_deliveries_server_all
on public.hero_alert_deliveries
for all
to anon, authenticated
using (public.hero_server_authorized())
with check (public.hero_server_authorized());

grant select, insert, update, delete on table public.hero_alert_deliveries to anon, authenticated;

-- Presence heartbeat (timestamp only, no location) and escalation state.
alter table public.hero_availability
  add column if not exists last_heartbeat_at timestamptz;

alter table public.hero_requests
  add column if not exists first_notified_at timestamptz,
  add column if not exists ack_deadline_at timestamptz,
  add column if not exists escalation_wave integer not null default 0;

create index if not exists hero_requests_escalation_idx
  on public.hero_requests (status, ack_deadline_at)
  where status = 'open';

-- Supabase Realtime: heroes subscribed with their own session receive their
-- delivery rows (owner-select RLS above scopes it). Guarded so re-running
-- or a project without the publication does not fail the migration.
do $$
begin
  alter publication supabase_realtime add table public.hero_alert_deliveries;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
