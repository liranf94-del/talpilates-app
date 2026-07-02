-- ============================================================================
-- טל פילאטיס — Phase C שלב 2: הודעות (announcements)
-- ----------------------------------------------------------------------------
-- טל מפרסמת הודעות מבוססות-תאריכים ("בתאריכים X–Y לא יתקיימו שיעורים").
-- לקוחות רואות רק הודעות פעילות שבחלון התאריכים — הסינון ב-RLS, בלי cron:
-- הודעה "נעלמת" מעצמה אחרי ends_on כי הפוליסי מפסיק להחזיר אותה.
-- בלי push / מייל / שירות בתשלום. ⚠️ additive ו-idempotent.
-- ============================================================================

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  starts_on date not null default ((now() at time zone 'Asia/Jerusalem')::date),
  ends_on date not null,
  active boolean not null default true,      -- false = ארכיון
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint announcements_dates_chk check (ends_on >= starts_on)
);

create index if not exists announcements_window_idx
  on public.announcements (active, starts_on, ends_on);

alter table public.announcements enable row level security;

-- אדמין: הכול (יצירה/עריכה/ארכוב/מחיקה)
drop policy if exists announcements_admin_all on public.announcements;
create policy announcements_admin_all on public.announcements
  for all using (public.is_admin()) with check (public.is_admin());

-- לקוחה מחוברת: קריאה בלבד, ורק הודעות פעילות שבחלון (זמן ישראל)
drop policy if exists announcements_client_read on public.announcements;
create policy announcements_client_read on public.announcements
  for select using (
    auth.role() = 'authenticated'
    and active
    and (now() at time zone 'Asia/Jerusalem')::date between starts_on and ends_on
  );
