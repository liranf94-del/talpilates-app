-- ============================================================================
-- טל פילאטיס — עבודה בקליניקות אחרות
-- ----------------------------------------------------------------------------
-- clinics: שם (כפי שמופיע בכותרת האירוע ביומן Google) ותעריף לשיעור.
-- clinic_lessons: שיעורים שהסתיימו, לפי היומן. נכתב רק ע"י sync-calendar-busy
--   (service role). admin בלבד. additive ו-idempotent.
-- ============================================================================

create table if not exists public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 2 and 50),
  rate_ils numeric(10, 2) not null check (rate_ils >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.clinic_lessons (
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  starts_at timestamptz not null,
  lessons int not null default 1 check (lessons > 0),
  amount_ils numeric(10, 2) not null,
  primary key (clinic_id, starts_at)
);

alter table public.clinics enable row level security;
alter table public.clinic_lessons enable row level security;

drop policy if exists clinics_admin on public.clinics;
create policy clinics_admin on public.clinics
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists clinic_lessons_admin on public.clinic_lessons;
create policy clinic_lessons_admin on public.clinic_lessons
  for select using (public.is_admin());
