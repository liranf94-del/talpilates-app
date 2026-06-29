-- ============================================================================
-- טל פילאטיס — תשתית ניהול זמינות (Phase 1)
-- ----------------------------------------------------------------------------
-- שתי טבלאות *תבנית* שמהן נוצרים סלוטים בפועל לטבלת availability הקיימת:
--   • availability_rules  — תבנית שבועית ("כל יום ג' 18:00–21:00")
--   • availability_blocks — חסימת תאריכים (חופשות / ימים לא זמינים)
-- טבלת availability נשארת מקור האמת לסלוטים שנוצרו בפועל.
-- RLS: admin בלבד (טל) — לקוחות לא קוראים/כותבים תבניות.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- תבנית זמינות שבועית
-- ----------------------------------------------------------------------------
create table public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  weekday int not null check (weekday between 0 and 6),   -- 0=ראשון .. 6=שבת
  start_time time not null,                                -- תחילת החלון
  end_time time not null,                                  -- סוף החלון
  slot_minutes int not null default 60                     -- אורך/מרווח כל סלוט
    check (slot_minutes between 10 and 240),
  allowed_services text[],                                 -- null = כל השירותים
  location_mode text,                                      -- לעיון/עתיד (availability לא מחזיק מיקום)
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index availability_rules_weekday_idx
  on public.availability_rules (weekday) where active;

-- ----------------------------------------------------------------------------
-- חסימת תאריכים (טווח כולל)
-- ----------------------------------------------------------------------------
create table public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date date not null,
  reason text,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index availability_blocks_range_idx
  on public.availability_blocks (start_date, end_date);

-- ----------------------------------------------------------------------------
-- RLS — admin בלבד
-- ----------------------------------------------------------------------------
alter table public.availability_rules  enable row level security;
alter table public.availability_blocks enable row level security;

create policy availability_rules_admin on public.availability_rules
  for all using (public.is_admin()) with check (public.is_admin());

create policy availability_blocks_admin on public.availability_blocks
  for all using (public.is_admin()) with check (public.is_admin());
