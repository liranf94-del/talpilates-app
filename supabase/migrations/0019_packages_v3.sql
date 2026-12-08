-- ============================================================================
-- טל פילאטיס — חבילות (v3 שלב 5): הקפאה, פג תוקף, שיעור קבוע
-- ----------------------------------------------------------------------------
-- הקפאה מאריכה את punch_cards.expires_at (התוקף האפקטיבי נשמר בשדה אחד, כך
-- שכל הקוד הקיים ממשיך לעבוד). שיעור קבוע: recurring_bookings שבועי, והזמנות
-- נוצרות 4 שבועות קדימה כשיש מועד פתוח. שבוע שבוטל לא נוצר מחדש.
-- הפונקציות נקראות רק מ-Edge Functions (service_role) ומ-pg_cron.
-- ============================================================================

create table if not exists public.punch_card_freezes (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.punch_cards(id) on delete cascade,
  from_date date not null,
  to_date date not null,
  reason text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (to_date >= from_date)
);
create index if not exists punch_card_freezes_card_idx on public.punch_card_freezes (card_id);

alter table public.punch_card_freezes enable row level security;
drop policy if exists freezes_read on public.punch_card_freezes;
create policy freezes_read on public.punch_card_freezes
  for select using (
    public.is_admin()
    or exists (
      select 1 from public.punch_cards pc
      where pc.id = punch_card_freezes.card_id and pc.client_id = auth.uid()
    )
  );
-- אין מדיניות כתיבה: רק דרך הפונקציות למטה

-- לקוחה לא יוצרת שיעור קבוע בעצמה (מאז 0002 זה היה אפשרי, ועכשיו זה מזמין)
drop policy if exists recurring_insert_own on public.recurring_bookings;

create unique index if not exists recurring_one_active_idx
  on public.recurring_bookings (client_id, weekday, start_time) where status = 'active';
create unique index if not exists bookings_recurring_date_idx
  on public.bookings (recurring_id, date) where recurring_id is not null;

-- ----------------------------------------------------------------------------
-- הקפאה
-- ----------------------------------------------------------------------------
create or replace function public.freeze_punch_card(
  p_card uuid, p_from date, p_to date, p_reason text, p_by uuid
) returns public.punch_cards
language plpgsql security definer set search_path = public
as $$
declare
  v_card punch_cards;
  v_today date := (now() at time zone 'Asia/Jerusalem')::date;
begin
  select * into v_card from punch_cards where id = p_card for update;
  if not found or v_card.status <> 'active' or v_card.expires_at is null
     or v_card.expires_at < v_today then
    raise exception 'card_not_freezable';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to < v_today
     or p_from > v_card.expires_at or p_to - p_from >= 365 then
    raise exception 'invalid_range';
  end if;
  if exists (
    select 1 from punch_card_freezes
    where card_id = p_card and from_date <= p_to and to_date >= p_from
  ) then
    raise exception 'overlap';
  end if;

  insert into punch_card_freezes (card_id, from_date, to_date, reason, created_by)
  values (p_card, p_from, p_to, nullif(left(btrim(coalesce(p_reason, '')), 200), ''), p_by);

  update punch_cards set expires_at = expires_at + (p_to - p_from + 1)
   where id = p_card returning * into v_card;
  return v_card;
end;
$$;

-- ביטול הקפאה: עתידית נמחקת, פעילה מתקצרת עד אתמול. התוקף מתקצר בהתאם.
create or replace function public.unfreeze_punch_card(p_freeze uuid)
returns public.punch_cards
language plpgsql security definer set search_path = public
as $$
declare
  v_freeze punch_card_freezes;
  v_card punch_cards;
  v_today date := (now() at time zone 'Asia/Jerusalem')::date;
  v_days int;
begin
  select * into v_freeze from punch_card_freezes where id = p_freeze for update;
  if not found or v_freeze.to_date < v_today then
    raise exception 'freeze_over';
  end if;

  if v_freeze.from_date >= v_today then
    v_days := v_freeze.to_date - v_freeze.from_date + 1;
    delete from punch_card_freezes where id = p_freeze;
  else
    v_days := v_freeze.to_date - v_today + 1;
    update punch_card_freezes set to_date = v_today - 1 where id = p_freeze;
  end if;

  update punch_cards set expires_at = expires_at - v_days
   where id = v_freeze.card_id returning * into v_card;
  return v_card;
end;
$$;

-- ----------------------------------------------------------------------------
-- כרטיסיות שתוקפן עבר
-- ----------------------------------------------------------------------------
create or replace function public.expire_punch_cards()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  v_count int;
begin
  update punch_cards set status = 'expired'
   where status = 'active'
     and expires_at < (now() at time zone 'Asia/Jerusalem')::date;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ----------------------------------------------------------------------------
-- שיעור קבוע
-- ----------------------------------------------------------------------------
create or replace function public.generate_recurring_bookings(p_recurring uuid default null)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_date date;
  v_slot uuid;
  v_today date := (now() at time zone 'Asia/Jerusalem')::date;
  v_surcharge numeric;
  v_count int := 0;
begin
  -- ריצה אחת בכל רגע
  perform pg_advisory_xact_lock(hashtext('generate_recurring_bookings'));
  select coalesce((value->>'home_surcharge')::numeric, 0) into v_surcharge
    from settings where key = 'pricing';

  for r in
    select rb.*, s.slug, s.base_price
      from recurring_bookings rb
      join services s on s.id = rb.service_id and s.active
     where rb.status = 'active' and rb.approved_at is not null
       and (p_recurring is null or rb.id = p_recurring)
     order by rb.created_at
  loop
    for v_date in
      select v_today + i from generate_series(0, 27) i
       where extract(dow from v_today + i) = r.weekday
    loop
      continue when (v_date + r.start_time) at time zone 'Asia/Jerusalem' <= now();
      -- כבר נוצר (גם אם בוטל = ויתור על השבוע), או שכבר יש לה שיעור באותה שעה
      continue when exists (
        select 1 from bookings b
         where (b.recurring_id = r.id and b.date = v_date)
            or (b.client_id = r.client_id and b.date = v_date
                and b.start_time = r.start_time and b.status in ('approved', 'pending'))
      );
      continue when exists (
        select 1 from availability_blocks where v_date between start_date and end_date
      );

      v_slot := null;
      update availability set status = 'booked', hold_expires_at = null
       where id = (
         select a.id from availability a
          where a.date = v_date and a.start_time = r.start_time and a.status = 'open'
            and (coalesce(cardinality(a.allowed_services), 0) = 0
                 or r.slug = any (a.allowed_services))
          limit 1
          for update
       ) and status = 'open'
      returning id into v_slot;
      continue when v_slot is null;

      insert into bookings (
        client_id, service_id, availability_id, date, start_time, location_mode,
        client_address, status, amount, recurring_id, approved_at
      ) values (
        r.client_id, r.service_id, v_slot, v_date, r.start_time, r.location_mode,
        r.client_address, 'approved',
        coalesce(r.base_price, 0)
          + case when r.location_mode = 'client_home' then coalesce(v_surcharge, 0) else 0 end,
        r.id, now()
      );
      v_count := v_count + 1;
    end loop;
  end loop;
  return v_count;
end;
$$;

-- סיום שיעור קבוע: השיעורים העתידיים שנוצרו ממנו מבוטלים בלי חיוב
create or replace function public.cancel_recurring_booking(p_recurring uuid)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  v_count int;
begin
  perform pg_advisory_xact_lock(hashtext('generate_recurring_bookings'));
  update recurring_bookings set status = 'cancelled'
   where id = p_recurring and status <> 'cancelled';
  if not found then
    raise exception 'recurring_not_found';
  end if;

  with cancelled as (
    update bookings
       set status = 'cancelled', cancelled_by = 'admin', cancelled_at = now(),
           cancellation_type = 'admin', cancellation_fee_amount = 0
     where recurring_id = p_recurring and status = 'approved'
       and (date + start_time) at time zone 'Asia/Jerusalem' > now()
    returning availability_id
  ), freed as (
    update availability set status = 'open', hold_expires_at = null
     where id in (select availability_id from cancelled) and status = 'booked'
  )
  select count(*) into v_count from cancelled;
  return v_count;
end;
$$;

revoke all on function public.freeze_punch_card(uuid, date, date, text, uuid) from public, anon, authenticated;
revoke all on function public.unfreeze_punch_card(uuid) from public, anon, authenticated;
revoke all on function public.expire_punch_cards() from public, anon, authenticated;
revoke all on function public.generate_recurring_bookings(uuid) from public, anon, authenticated;
revoke all on function public.cancel_recurring_booking(uuid) from public, anon, authenticated;
grant execute on function public.freeze_punch_card(uuid, date, date, text, uuid) to service_role;
grant execute on function public.unfreeze_punch_card(uuid) to service_role;
grant execute on function public.expire_punch_cards() to service_role;
grant execute on function public.generate_recurring_bookings(uuid) to service_role;
grant execute on function public.cancel_recurring_booking(uuid) to service_role;

-- ----------------------------------------------------------------------------
-- הרצה יומית (pg_cron, חינם). 01:10 UTC = לפנות בוקר בישראל.
-- ----------------------------------------------------------------------------
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule(
    'talpilates-daily-packages', '10 1 * * *',
    'select public.expire_punch_cards(); select public.generate_recurring_bookings();'
  );
exception when others then
  raise warning 'pg_cron לא הופעל (%). יש להפעיל ב-Database > Extensions ולהריץ שוב.', sqlerrm;
end;
$$;
