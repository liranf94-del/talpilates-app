-- ============================================================================
-- טל פילאטיס — שירות עצמי (v3 שלב 7): החלפת מועד ורשימת המתנה
-- ----------------------------------------------------------------------------
-- reschedule_booking: בטרנזקציה אחת תופסת את המועד החדש, יוצרת הזמנה חדשה,
-- מבטלת את הישנה (cancellation_type='rescheduled', בלי חיוב) ומשחררת את המועד
-- הישן. נקראת רק מ-Edge Function reschedule-booking (service_role).
-- waitlist_requests: "עדכנו אותי אם מתפנה". waitlist-notify רצה כל 5 דקות.
-- נדרש: ה-secret 'cron_secret' ב-Vault (כבר נוצר לקראת 0020).
-- ============================================================================

alter table public.bookings
  add column if not exists rescheduled_to uuid references public.bookings(id) on delete set null;

create or replace function public.reschedule_booking(p_booking uuid, p_slot uuid, p_client uuid)
returns public.bookings
language plpgsql security definer set search_path = public
as $$
declare
  v_old bookings;
  v_new bookings;
  v_slot availability;
  v_slug text;
  v_pending boolean;
  v_start timestamptz;
  v_deadline timestamptz;
  v_policy jsonb;
begin
  select * into v_old from bookings where id = p_booking for update;
  if not found or v_old.client_id is distinct from p_client then
    raise exception 'booking_not_found';
  end if;
  if v_old.status not in ('approved', 'pending') then
    raise exception 'not_reschedulable';
  end if;
  v_start := (v_old.date + v_old.start_time) at time zone 'Asia/Jerusalem';
  if v_start <= now() then
    raise exception 'lesson_passed';
  end if;
  -- אותו כלל כמו בביטול: בקשה ממתינה תמיד אפשר, שיעור מאושר רק 24 שעות לפני
  v_pending := v_old.status = 'pending';
  if not v_pending and v_start - now() < interval '24 hours' then
    raise exception 'too_late';
  end if;

  select * into v_slot from availability where id = p_slot for update;
  if not found or v_slot.status <> 'open' then
    raise exception 'slot_taken';
  end if;
  v_start := (v_slot.date + v_slot.start_time) at time zone 'Asia/Jerusalem';
  if v_start <= now() or exists (
    select 1 from availability_blocks where v_slot.date between start_date and end_date
  ) then
    raise exception 'slot_taken';
  end if;
  select slug into v_slug from services where id = v_old.service_id;
  if coalesce(cardinality(v_slot.allowed_services), 0) > 0
     and not coalesce(v_slug = any (v_slot.allowed_services), false) then
    raise exception 'service_not_allowed';
  end if;

  if v_pending then
    select value into v_policy from settings where key = 'policy';
    v_deadline := least(
      now() + make_interval(hours => coalesce((v_policy->>'decide_window_hours')::int, 72)),
      v_start - make_interval(hours => coalesce((v_policy->>'min_hours_before_class')::int, 6))
    );
  end if;

  update availability
     set status = case when v_pending then 'held' else 'booked' end,
         hold_expires_at = v_deadline
   where id = p_slot;

  -- בלי recurring_id: ההזמנה הישנה נשארת "השבוע של השיעור הקבוע" ולכן לא נוצר מחדש
  insert into bookings (
    client_id, service_id, availability_id, date, start_time, location_mode,
    client_address, notes, status, amount, approved_at, decide_deadline
  ) values (
    v_old.client_id, v_old.service_id, p_slot, v_slot.date, v_slot.start_time,
    v_old.location_mode, v_old.client_address, v_old.notes, v_old.status,
    v_old.amount, case when v_pending then null else now() end, v_deadline
  ) returning * into v_new;

  update bookings
     set status = 'cancelled', cancelled_by = 'client', cancelled_at = now(),
         cancellation_type = 'rescheduled', cancellation_fee_amount = 0,
         rescheduled_to = v_new.id
   where id = v_old.id;

  -- תשלום שכבר נרשם על השיעור עובר איתו
  update payment_records set booking_id = v_new.id where booking_id = v_old.id;

  update availability set status = 'open', hold_expires_at = null
   where id = v_old.availability_id and status in ('held', 'booked');

  return v_new;
end;
$$;

revoke all on function public.reschedule_booking(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.reschedule_booking(uuid, uuid, uuid) to service_role;

-- ----------------------------------------------------------------------------
-- רשימת המתנה
-- ----------------------------------------------------------------------------
create table if not exists public.waitlist_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  service_slug text not null check (service_slug in ('mat', 'equipment', 'rehab')),
  location_mode text not null
    check (location_mode in ('tal_kfar_yona', 'tal_oranit', 'client_home')),
  date_from date not null,
  date_to date not null,
  time_from time not null,
  time_to time not null,
  status text not null default 'active' check (status in ('active', 'done')),
  created_at timestamptz not null default now(),
  check (date_to >= date_from and date_to - date_from <= 60),
  check (time_to >= time_from)
);
create index if not exists waitlist_active_idx
  on public.waitlist_requests (created_at) where status = 'active';

alter table public.waitlist_requests enable row level security;
drop policy if exists waitlist_select on public.waitlist_requests;
create policy waitlist_select on public.waitlist_requests
  for select using (client_id = auth.uid() or public.is_admin());
drop policy if exists waitlist_insert_own on public.waitlist_requests;
create policy waitlist_insert_own on public.waitlist_requests
  for insert with check (client_id = auth.uid() and status = 'active');
drop policy if exists waitlist_delete_own on public.waitlist_requests;
create policy waitlist_delete_own on public.waitlist_requests
  for delete using (client_id = auth.uid() or public.is_admin());

-- עד 5 בקשות פתוחות למתאמנת (שלא תהפוך למקור הצפה)
create or replace function public.limit_waitlist_requests()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from waitlist_requests
       where client_id = new.client_id and status = 'active'
         and date_to >= (now() at time zone 'Asia/Jerusalem')::date) >= 5 then
    raise exception 'waitlist_limit';
  end if;
  return new;
end;
$$;
drop trigger if exists waitlist_limit on public.waitlist_requests;
create trigger waitlist_limit
  before insert on public.waitlist_requests
  for each row execute function public.limit_waitlist_requests();

-- הזמינה מועד שמתאים לבקשה: הבקשה נסגרת
create or replace function public.close_waitlist_on_booking()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.status in ('approved', 'pending') then
    update waitlist_requests w set status = 'done'
      from services s
     where s.id = new.service_id and s.slug = w.service_slug
       and w.client_id = new.client_id and w.status = 'active'
       and new.date between w.date_from and w.date_to
       and new.start_time between w.time_from and w.time_to;
  end if;
  return new;
end;
$$;
drop trigger if exists bookings_close_waitlist on public.bookings;
create trigger bookings_close_waitlist
  after insert on public.bookings
  for each row execute function public.close_waitlist_on_booking();

-- מועד שהתפנה שוב: מוחקים את הסימון "כבר הודענו", כדי להודיע שוב
create or replace function public.reset_waitlist_log()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  delete from notification_log where key like 'waitlist:%:' || new.id::text;
  return new;
end;
$$;
drop trigger if exists availability_reopened on public.availability;
create trigger availability_reopened
  after update of status on public.availability
  for each row when (new.status = 'open' and old.status <> 'open')
  execute function public.reset_waitlist_log();

-- ----------------------------------------------------------------------------
-- כל 5 דקות, רק כשיש בקשה פתוחה
-- ----------------------------------------------------------------------------
do $$
begin
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  perform cron.schedule(
    'talpilates-waitlist', '*/5 * * * *',
    $job$
    select net.http_post(
      url := 'https://maosjvzxgilcpztcpgvk.supabase.co/functions/v1/waitlist-notify',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb
    )
    where exists (
      select 1 from public.waitlist_requests
       where status = 'active' and date_to >= (now() at time zone 'Asia/Jerusalem')::date
    );
    $job$
  );
exception when others then
  raise warning 'התזמון לא הופעל (%). יש להפעיל pg_cron ו-pg_net ולהריץ שוב.', sqlerrm;
end;
$$;
