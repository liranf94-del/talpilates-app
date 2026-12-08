-- ============================================================================
-- טל פילאטיס — מקצועי (v3 שלב 8): סיכום מפגש, תרגילים לבית, מעקב, שאלון היכרות
-- ----------------------------------------------------------------------------
-- בלי כסף ובלי סטטוסים, לכן כתיבה ישירה מהדפדפן תחת RLS (בלי Edge Functions).
-- ============================================================================

-- סיכום מפגש: טל בלבד
create table if not exists public.session_notes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  booking_id uuid unique references public.bookings(id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists session_notes_client_idx
  on public.session_notes (client_id, created_at desc);
alter table public.session_notes enable row level security;
drop policy if exists session_notes_admin on public.session_notes;
create policy session_notes_admin on public.session_notes
  for all using (public.is_admin()) with check (public.is_admin());

-- תרגילים לבית: טל כותבת, המתאמנת קוראת את שלה
create table if not exists public.home_exercises (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  url text not null check (url ~ '^https://[^[:space:]]+$' and char_length(url) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists home_exercises_client_idx on public.home_exercises (client_id);
alter table public.home_exercises enable row level security;
drop policy if exists home_exercises_read on public.home_exercises;
create policy home_exercises_read on public.home_exercises
  for select using (client_id = auth.uid() or public.is_admin());
drop policy if exists home_exercises_admin on public.home_exercises;
create policy home_exercises_admin on public.home_exercises
  for all using (public.is_admin()) with check (public.is_admin());

-- תזכורות מעקב: טל בלבד
create table if not exists public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  due_date date not null,
  note text check (char_length(note) <= 300),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists follow_ups_open_idx
  on public.follow_ups (due_date) where done_at is null;
alter table public.follow_ups enable row level security;
drop policy if exists follow_ups_admin on public.follow_ups;
create policy follow_ups_admin on public.follow_ups
  for all using (public.is_admin()) with check (public.is_admin());

-- שאלון לשיעור ראשון: המתאמנת ממלאת פעם אחת
create table if not exists public.intake_answers (
  client_id uuid primary key default auth.uid()
    references public.profiles(id) on delete cascade,
  goals text check (char_length(goals) <= 1000),
  injuries text check (char_length(injuries) <= 1000),
  experience text check (char_length(experience) <= 1000),
  created_at timestamptz not null default now()
);
alter table public.intake_answers enable row level security;
drop policy if exists intake_read on public.intake_answers;
create policy intake_read on public.intake_answers
  for select using (client_id = auth.uid() or public.is_admin());
drop policy if exists intake_insert_own on public.intake_answers;
create policy intake_insert_own on public.intake_answers
  for insert with check (client_id = auth.uid());
