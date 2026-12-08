-- ============================================================================
-- טל פילאטיס — ביטול יום שלם (v3 שלב 4)
-- ----------------------------------------------------------------------------
-- admin_cancel_day: בטרנזקציה אחת חוסם את מועדי היום, מבטל את השיעורים שטרם
-- התחילו (cancellation_type='admin', בלי חיוב ובלי ניכוי) ומוסיף חסימת תאריך
-- כדי ש-generate-availability לא יפתח את היום מחדש.
-- נקראת רק מ-Edge Function admin-cancel-day (service_role).
-- ============================================================================

create or replace function public.admin_cancel_day(p_date date, p_reason text default null)
returns setof public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 200), '');
begin
  if p_date is null or p_date < (now() at time zone 'Asia/Jerusalem')::date then
    raise exception 'invalid_date';
  end if;

  -- קודם המועדים: נעילת השורות עוצרת הזמנות מקבילות
  update availability
     set status = 'blocked', hold_expires_at = null
   where date = p_date
     and status <> 'blocked'
     and (date + start_time) at time zone 'Asia/Jerusalem' > now();

  if not exists (
    select 1 from availability_blocks where p_date between start_date and end_date
  ) then
    insert into availability_blocks (start_date, end_date, reason)
    values (p_date, p_date, v_reason);
  end if;

  return query
  update bookings
     set status = 'cancelled',
         cancelled_by = 'admin',
         cancelled_at = now(),
         cancellation_type = 'admin',
         cancellation_fee_amount = 0,
         admin_action_note = v_reason
   where date = p_date
     and status in ('approved', 'pending')
     and (date + start_time) at time zone 'Asia/Jerusalem' > now()
  returning *;
end;
$$;

revoke all on function public.admin_cancel_day(date, text) from public, anon, authenticated;
grant execute on function public.admin_cancel_day(date, text) to service_role;

-- הזמנה שנעלה מועד רגע לפני ביטול היום לא תיכתב על מועד שכבר נחסם
create or replace function public.reject_booking_on_blocked_slot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if new.status in ('approved', 'pending') and new.availability_id is not null then
    select status into v_status from availability
     where id = new.availability_id for share;
    if v_status = 'blocked' then
      raise exception 'slot_blocked';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_reject_blocked_slot on public.bookings;
create trigger bookings_reject_blocked_slot
  before insert on public.bookings
  for each row execute function public.reject_booking_on_blocked_slot();
