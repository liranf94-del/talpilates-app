-- ============================================================================
-- טל פילאטיס — התראות (v3 שלב 6): Web Push, תזכורות, ימי הולדת
-- ----------------------------------------------------------------------------
-- לפני ההרצה: לשמור ב-Vault את אותו ערך של ה-secret CRON_SECRET:
--   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
-- ============================================================================

alter table public.profiles
  add column if not exists birth_date date,
  add column if not exists notify_prefs jsonb not null default '{}'::jsonb;

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  -- השרת שולח POST לכתובת הזו, לכן רק שירותי ה-Push המוכרים
  check (endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/')
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists push_select_own on public.push_subscriptions;
create policy push_select_own on public.push_subscriptions
  for select using (user_id = auth.uid());
drop policy if exists push_delete_own on public.push_subscriptions;
create policy push_delete_own on public.push_subscriptions
  for delete using (user_id = auth.uid());

-- רישום דרך פונקציה: מכשיר שעבר למשתמשת אחרת מחליף בעלות
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- מה כבר נשלח (כל תזכורת פעם אחת). service_role בלבד: RLS בלי מדיניות.
create table if not exists public.notification_log (
  key text primary key,
  created_at timestamptz not null default now()
);
alter table public.notification_log enable row level security;

-- מתי נשלחת תזכורת לפני שיעור (טל משנה בהגדרות)
insert into public.settings (key, value)
values ('reminders', '{"evening": true, "morning": false}'::jsonb)
on conflict (key) do nothing;

-- ----------------------------------------------------------------------------
-- כל שעה: send-reminders מחליטה לפי שעון ישראל אם יש מה לשלוח
-- ----------------------------------------------------------------------------
do $$
begin
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  perform cron.schedule(
    'talpilates-reminders', '5 * * * *',
    $job$
    select net.http_post(
      url := 'https://maosjvzxgilcpztcpgvk.supabase.co/functions/v1/send-reminders',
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
