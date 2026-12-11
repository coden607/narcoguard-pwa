-- Consent-based error reports. A person who hits a problem can send a report
-- with explicit per-report consent. Reports carry only what the person
-- agrees to send: their words, the error text they saw, the page path (no
-- query string), the app version and a coarse browser label. No names,
-- health details, location, contacts or anything that identifies them.
-- Nothing is captured automatically: nothing is sent unless the person
-- opens the form, ticks consent, and presses send.

create table if not exists public.error_reports (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(message) between 1 and 1000),
  error_text text check (error_text is null or char_length(error_text) <= 2000),
  page_path text not null check (page_path ~ '^/[a-z0-9/_-]*$' and char_length(page_path) <= 200),
  app_version text not null check (char_length(app_version) between 1 and 128),
  browser text check (browser is null or char_length(browser) <= 120),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists error_reports_created_idx
  on public.error_reports(created_at desc);

alter table public.error_reports enable row level security;

-- No client-side access at all: reports are written server-side with the
-- service role after the route validates consent, and read by the team in
-- the Supabase dashboard. No select/insert/update/delete policy for anon
-- or authenticated is granted here.
