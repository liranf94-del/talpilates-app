-- ============================================================================
-- טל פילאטיס — Phase B: כרטיסיות / יתרת שיעורים (ניהול ידני, בלי תשלומים)
-- ----------------------------------------------------------------------------
-- plans = קטלוג; punch_cards (קיים) מורחב ליתרה ללקוחה; punch_card_usages = ניצול
-- לפי מחזור חיי השיעור. ניכוי idempotent דרך UNIQUE(booking_id).
-- ⚠️ additive ו-idempotent. לא לערוך מיגרציות קודמות.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) קטלוג מסלולים/כרטיסיות
-- ----------------------------------------------------------------------------
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  service_slug text,                       -- 'mat' | 'equipment' | 'rehab'
  title text not null,
  plan_type text not null
    check (plan_type in ('single', 'package', 'monthly', 'contact')),
  lessons_count int,
  price_ils numeric,                       -- null = "צרי קשר"
  price_per_lesson numeric,
  validity_days int,
  location_mode text,                      -- 'client_home' לבית; null = לפי השירות
  active boolean not null default true,
  sort_order int not null default 0,
  metadata jsonb,
  created_at timestamptz not null default now()
);
create index if not exists plans_active_idx on public.plans (active, sort_order);

-- ----------------------------------------------------------------------------
-- 2) הרחבת punch_cards (משתמשים מחדש ב-total/remaining הקיימים)
-- ----------------------------------------------------------------------------
alter table public.punch_cards
  add column if not exists plan_id uuid references public.plans(id),
  add column if not exists location_mode text,
  add column if not exists purchased_at date,
  add column if not exists expires_at date,
  add column if not exists status text not null default 'active'
    check (status in ('active', 'used_up', 'expired', 'cancelled')),
  add column if not exists admin_note text,
  add column if not exists created_by uuid references public.profiles(id);
create index if not exists punch_cards_active_idx
  on public.punch_cards (client_id, status);

-- ----------------------------------------------------------------------------
-- 3) טבלת ניצולים — idempotent דרך UNIQUE(booking_id)
-- ----------------------------------------------------------------------------
create table if not exists public.punch_card_usages (
  id uuid primary key default gen_random_uuid(),
  punch_card_id uuid not null references public.punch_cards(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  usage_type text not null
    check (usage_type in ('completed', 'no_show', 'late_cancel', 'manual')),
  used_at timestamptz not null default now(),
  restored_at timestamptz,
  created_at timestamptz not null default now(),
  unique (booking_id)
);
create index if not exists punch_card_usages_card_idx
  on public.punch_card_usages (punch_card_id);

-- ----------------------------------------------------------------------------
-- 4) RLS
-- ----------------------------------------------------------------------------
alter table public.plans enable row level security;
create policy plans_read on public.plans
  for select using (auth.role() = 'authenticated');
create policy plans_admin_write on public.plans
  for all using (public.is_admin()) with check (public.is_admin());

alter table public.punch_card_usages enable row level security;
create policy usages_select_own on public.punch_card_usages
  for select using (
    public.is_admin()
    or exists (
      select 1 from public.punch_cards pc
      where pc.id = punch_card_usages.punch_card_id
        and pc.client_id = auth.uid()
    )
  );
create policy usages_admin_write on public.punch_card_usages
  for all using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5) Seed קטלוג (מחירון מאושר). idempotent.
-- ----------------------------------------------------------------------------
insert into public.plans
  (slug, service_slug, title, plan_type, lessons_count, price_ils, price_per_lesson, validity_days, location_mode, sort_order)
values
  ('mat_single',       'mat',       'פילאטיס מזרן — שיעור בודד',        'single',  1,    180, 180, null, 'tal_oranit',  1),
  ('mat_10',           'mat',       'כרטיסיית 10 — פילאטיס מזרן',        'package', 10,   1600,160, 120,  'tal_oranit',  2),
  ('mat_monthly',      'mat',       'מנוי חודשי — מזרן',                 'contact', null, null,null,30,   'tal_oranit',  3),
  ('equipment_single', 'equipment', 'פילאטיס מכשירים — שיעור בודד',     'single',  1,    250, 250, null, null,          4),
  ('equipment_10',     'equipment', 'כרטיסיית 10 — מכשירים',             'package', 10,   2250,225, 120,  null,          5),
  ('equipment_monthly','equipment', 'מנוי חודשי — 4 שיעורי מכשירים',    'monthly', 4,    899, null,30,   null,          6),
  ('rehab_single',     'rehab',     'פילאטיס שיקומי — שיעור בודד',       'single',  1,    250, 250, null, null,          7),
  ('rehab_10',         'rehab',     'כרטיסיית 10 — שיקומי',              'package', 10,   2250,225, 120,  null,          8),
  ('rehab_monthly',    'rehab',     'מנוי חודשי — 4 שיעורי שיקומי',     'monthly', 4,    899, null,30,   null,          9),
  ('home_single',      'mat',       'שיעור פרטי עד הבית',                'single',  1,    220, 220, null, 'client_home', 10),
  ('home_5',           'mat',       'כרטיסיית 5 — עד הבית',              'package', 5,    1150,230, 90,   'client_home', 11),
  ('home_monthly',     'mat',       'מנוי חודשי — 4 שיעורים עד הבית',   'contact', 4,    null,null,30,   'client_home', 12)
on conflict (slug) do nothing;
