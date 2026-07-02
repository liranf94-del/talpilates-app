-- ============================================================================
-- טל פילאטיס — Phase C2: תשלומים ידניים (payments ledger)
-- ----------------------------------------------------------------------------
-- פנקס תשלומים: מי חייבת כמה ולמה / מי שילמה, איך ומתי. בלי ספק סליקה,
-- בלי חשבוניות, בלי חיוב אוטומטי — רישום בלבד (₪0 עלות קבועה).
--
-- עקרונות:
--   • additive בלבד — אף טבלה קיימת לא משתנה. rollback = drop table.
--   • שורות נוצרות ע"י service role (בתוך ה-Edge Functions הקיימות) או ע"י
--     טל מהאפליקציה. לקוחה קוראת את השורות שלה בלבד — אף פעולה.
--   • unique על booking_id / plan_request_id ⇒ יצירה אוטומטית idempotent
--     (NULLs לא מתנגשים ב-Postgres, אז חיובים ידניים בלי קישור — חופשיים).
--   • הסכום הוא snapshot מרגע היצירה — לא מחושב מחדש לעולם.
-- ============================================================================

create table if not exists public.payment_records (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id),
  amount_ils numeric not null check (amount_ils >= 0),
  kind text not null
    check (kind in ('lesson', 'no_show', 'late_cancel', 'package', 'membership', 'other')),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'waived')),
  method text
    check (method in ('bit', 'cash', 'bank_transfer', 'other')),
  paid_at timestamptz,
  note text,                                    -- טקסט חיוב ניטרלי (גלוי ללקוחה!)
  booking_id uuid unique references public.bookings(id),
  plan_request_id uuid unique references public.plan_requests(id),
  punch_card_id uuid references public.punch_cards(id),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists payment_records_client_idx on public.payment_records (client_id, created_at desc);
create index if not exists payment_records_status_idx on public.payment_records (status, created_at desc);

alter table public.payment_records enable row level security;

-- אדמין: הכול (יצירה ידנית, סימון כשולם, ויתור, ביטול-סימון)
drop policy if exists payment_records_admin_all on public.payment_records;
create policy payment_records_admin_all on public.payment_records
  for all using (public.is_admin()) with check (public.is_admin());

-- לקוחה: קריאה בלבד של השורות שלה. אין insert/update/delete ללקוחות בכלל.
drop policy if exists payment_records_client_read on public.payment_records;
create policy payment_records_client_read on public.payment_records
  for select using (client_id = auth.uid() or public.is_admin());
