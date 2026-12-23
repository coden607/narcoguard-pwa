-- Hero decline: a notified Hero can explicitly decline a request.
-- Steve approved turning real-time Hero alerts on in production on
-- 2026-12-23. Declining records the choice, stops escalation to that Hero,
-- and leaves the request open for other nearby Heroes. 911 stays primary.
alter table public.hero_alert_deliveries
  drop constraint if exists hero_alert_deliveries_status_check;
alter table public.hero_alert_deliveries
  add constraint hero_alert_deliveries_status_check
  check (status in ('queued', 'sent', 'delivered', 'failed', 'acked', 'declined'));
