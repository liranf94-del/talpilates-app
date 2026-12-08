-- ============================================================================
-- טל פילאטיס — v3 שלב 9: צמיחה ודוחות
-- לידים (מאיפה הגיעו + הביאי חברה), בקשת ביקורת, טוקן ליומן ICS.
-- additive ו-idempotent.
-- ============================================================================

create table if not exists public.leads (
  client_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  utm_source text check (length(utm_source) <= 100),
  utm_medium text check (length(utm_medium) <= 100),
  utm_campaign text check (length(utm_campaign) <= 100),
  landing_page text check (length(landing_page) <= 300),
  referrer text check (length(referrer) <= 300),
  referred_by uuid references public.profiles(id) on delete set null check (referred_by <> client_id),
  rewarded_at timestamptz,                       -- טל טיפלה בהטבה למי שהזמינה
  created_at timestamptz not null default now()
);

alter table public.leads enable row level security;

drop policy if exists leads_admin_all on public.leads;
create policy leads_admin_all on public.leads
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists leads_client_insert on public.leads;
create policy leads_client_insert on public.leads
  for insert with check (client_id = auth.uid() and rewarded_at is null);

alter table public.profiles add column if not exists review_requested_at timestamptz;

-- טוקן לקישור היומן. לא ב-settings: כל מחוברת קוראת אותו.
create table if not exists public.calendar_feed_tokens (
  id boolean primary key default true check (id),
  token uuid not null default gen_random_uuid()
);

alter table public.calendar_feed_tokens enable row level security;

drop policy if exists calendar_feed_tokens_admin on public.calendar_feed_tokens;
create policy calendar_feed_tokens_admin on public.calendar_feed_tokens
  for all using (public.is_admin()) with check (public.is_admin());

-- פריטי "לטיפול" של שלב 9. security invoker: ה-RLS חל, ורק אדמין מקבלת שורות.
create or replace function public.growth_todos()
returns table (kind text, client_id uuid, full_name text, phone text, referrer_name text)
language sql stable
set search_path = public, pg_temp
as $$
  -- חברה שהגיעה בקישור וסיימה שיעור ראשון
  select 'referral', p.id, p.full_name, p.phone, r.full_name
  from leads l
  join profiles p on p.id = l.client_id
  join profiles r on r.id = l.referred_by
  where public.is_admin() and l.rewarded_at is null
    and exists (select 1 from bookings b where b.client_id = p.id and b.status = 'completed')
  union all
  -- חמישה שיעורים ומעלה, פעילה בחודשיים האחרונים, עוד לא התבקשה ביקורת
  select 'review', p.id, p.full_name, p.phone, null
  from profiles p
  join bookings b on b.client_id = p.id and b.status = 'completed'
  where public.is_admin() and p.role = 'client' and p.review_requested_at is null
  group by p.id
  having count(*) >= 5 and max(b.date) >= current_date - 60
$$;
