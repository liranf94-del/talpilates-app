-- ============================================================================
-- טל פילאטיס — סכמה ראשונית (Phase 0)
-- מימוש סעיף 5 בתוכנית הבנייה. כולל RLS על כל טבלה.
-- סדר הטבלאות מסודר לפי תלויות מפתח זר.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- פרופילים (מקושר ל-auth.users)
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text not null,
  email text,
  role text not null default 'client' check (role in ('client', 'admin')),
  health_declaration jsonb,
  health_declared_at timestamptz,
  internal_notes text,                 -- הערות פנימיות של טל (לא נחשף ללקוחה)
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- שירותים (3 בלבד)
-- ----------------------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,           -- 'mat' | 'equipment' | 'rehab'
  name text not null,
  duration_min int not null default 50,
  base_price numeric,                  -- שיקומי = null ("לפי הערכה")
  location_mode text not null,         -- 'tal_kfar_yona' | 'tal_oranit_or_home' | 'consult'
  active boolean not null default true,
  sort_order int not null default 0
);

-- ----------------------------------------------------------------------------
-- זמינות לפי תאריך
-- ----------------------------------------------------------------------------
create table public.availability (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  start_time time not null,
  end_time time not null,
  allowed_services text[],             -- אילו שירותים אפשר להזמין לסלוט
  status text not null default 'open'  -- 'open' | 'held' | 'booked' | 'blocked'
    check (status in ('open', 'held', 'booked', 'blocked')),
  hold_expires_at timestamptz,         -- נעילה זמנית בזמן תשלום
  created_at timestamptz not null default now()
);
create index availability_date_idx on public.availability (date, status);

-- ----------------------------------------------------------------------------
-- שיבוץ קבוע (מוגדר לפני bookings כי bookings מפנה אליו)
-- ----------------------------------------------------------------------------
create table public.recurring_bookings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  service_id uuid references public.services(id),
  weekday int not null check (weekday between 0 and 6),
  start_time time not null,
  location_mode text not null,
  client_address text,
  status text not null default 'active'
    check (status in ('active', 'paused', 'cancelled')),
  approved_at timestamptz,
  next_date date,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- הזמנות
-- ----------------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  service_id uuid references public.services(id),
  availability_id uuid references public.availability(id),
  date date not null,
  start_time time not null,
  location_mode text not null,
  client_address text,                 -- רק ל'אצלך בבית'
  notes text,
  status text not null default 'pending'
    check (status in ('pending','approved','declined','expired','completed','no_show','cancelled')),
  amount numeric not null default 0,
  recurring_id uuid references public.recurring_bookings(id),
  approved_at timestamptz,
  decide_deadline timestamptz,         -- min(72ש' מהיצירה, 6ש' לפני השיעור)
  google_event_id text,
  created_at timestamptz not null default now()
);
create index bookings_client_idx on public.bookings (client_id, created_at desc);
create index bookings_status_idx on public.bookings (status, decide_deadline);

-- ----------------------------------------------------------------------------
-- תשלומים
-- ----------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  grow_transaction_id text,
  amount numeric not null,
  status text not null default 'pending'
    check (status in ('pending','paid','refunded','failed')),
  invoice_url text,
  paid_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_booking_idx on public.payments (booking_id);

-- ----------------------------------------------------------------------------
-- כרטיסיות (שלב 2)
-- ----------------------------------------------------------------------------
create table public.punch_cards (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  service_slug text,
  total int not null,
  remaining int not null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- הגדרות (key-value): מחירון, פרטי טל, תבנית זמינות וכו'
-- ----------------------------------------------------------------------------
create table public.settings (
  key text primary key,
  value jsonb
);

-- ============================================================================
-- פונקציית עזר: האם המשתמש הנוכחי אדמין?
-- SECURITY DEFINER כדי שלא ייווצר רקורסיה במדיניות RLS על profiles.
-- ============================================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;
