-- ============================================================================
-- טל פילאטיס — זמנים תפוסים מ-Google Calendar
-- ----------------------------------------------------------------------------
-- calendar_sources: הכתובת הסודית (iCal) של יומן אחד או יותר. admin בלבד,
--   ולא ב-settings, כי settings נקרא לכל מחוברת.
-- availability.calendar_busy: המועד חופף לאירוע ביומן. מועד פתוח שחופף
--   נסגר (status='blocked'), ונפתח שוב כשהאירוע נמחק. מועד שכבר נקבע לא
--   מתבטל, רק מסומן, וטל רואה אותו ב"לטיפול".
-- sync-calendar-busy רצה כל חצי שעה (pg_cron). נדרש: 'cron_secret' ב-Vault.
-- additive ו-idempotent.
-- ============================================================================

create table if not exists public.calendar_sources (
  id uuid primary key default gen_random_uuid(),
  label text check (length(label) <= 50),
  url text not null check (url ~ '^https://' and length(url) <= 1000),
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

alter table public.calendar_sources enable row level security;

drop policy if exists calendar_sources_admin on public.calendar_sources;
create policy calendar_sources_admin on public.calendar_sources
  for all using (public.is_admin()) with check (public.is_admin());

alter table public.availability
  add column if not exists calendar_busy boolean not null default false;

do $$
begin
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  perform cron.schedule(
    'talpilates-calendar-busy', '*/30 * * * *',
    $job$
    select net.http_post(
      url := 'https://maosjvzxgilcpztcpgvk.supabase.co/functions/v1/sync-calendar-busy',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb
    );
    $job$
  );
exception when others then
  raise warning 'התזמון לא הופעל (%). יש להפעיל pg_cron ו-pg_net ולהריץ שוב.', sqlerrm;
end;
$$;
