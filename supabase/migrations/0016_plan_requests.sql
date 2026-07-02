-- ============================================================================
-- טל פילאטיס — Phase C שלב 3: בקשות חבילה ומנוי (plan_requests)
-- ----------------------------------------------------------------------------
-- לקוחה מבקשת לרכוש חבילה / להצטרף למנוי מתוך הקטלוג (plans). אין תשלום
-- אונליין: טל מסדרת תשלום ידנית (ביט/העברה/מזומן) ומאשרת — האישור יוצר
-- punch_card דרך Edge Function decide-plan-request (service role, idempotent).
-- ⚠️ additive ו-idempotent. לא לערוך מיגרציות קודמות. לא משנים punch_cards.
-- ============================================================================

create table if not exists public.plan_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id),
  plan_id uuid not null references public.plans(id),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined', 'cancelled')),
  note text,                                   -- הערת הלקוחה (רשות)
  decline_reason text,                         -- סיבת דחייה (רשות)
  punch_card_id uuid references public.punch_cards(id),  -- נוצר באישור
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- בקשה ממתינה אחת לכל לקוחה+מסלול (מונע כפילויות בלחיצה כפולה)
create unique index if not exists plan_requests_one_pending_idx
  on public.plan_requests (client_id, plan_id)
  where status = 'pending';

create index if not exists plan_requests_status_idx
  on public.plan_requests (status, created_at desc);

alter table public.plan_requests enable row level security;

-- לקוחה: יוצרת בקשות לעצמה בלבד, ותמיד במצב pending (אי אפשר לאשר לעצמך)
drop policy if exists plan_requests_client_insert on public.plan_requests;
create policy plan_requests_client_insert on public.plan_requests
  for insert with check (
    client_id = auth.uid()
    and status = 'pending'
    and punch_card_id is null
    and decided_by is null
  );

-- לקוחה: רואה רק את הבקשות שלה
drop policy if exists plan_requests_client_read on public.plan_requests;
create policy plan_requests_client_read on public.plan_requests
  for select using (client_id = auth.uid() or public.is_admin());

-- אדמין: עדכון/מחיקה (ההכרעה עצמה עוברת דרך Edge Function, אבל הפוליסי
-- מאפשר גם תיקונים ידניים מהדשבורד אם צריך)
drop policy if exists plan_requests_admin_write on public.plan_requests;
create policy plan_requests_admin_write on public.plan_requests
  for update using (public.is_admin()) with check (public.is_admin());
