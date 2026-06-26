-- ============================================================================
-- טל פילאטיס — Row Level Security (סעיף 5 + 11)
-- עיקרון: לקוחה רואה/עורכת רק את השורות שלה. טל (admin) רואה הכל.
-- כל שינוי כספי/סטטוס תשלום נעשה רק דרך Edge Functions עם service_role,
-- שעוקף RLS — ולכן אין כאן מדיניות INSERT/UPDATE ללקוח על payments/בקרת סטטוס.
-- ============================================================================

alter table public.profiles            enable row level security;
alter table public.services            enable row level security;
alter table public.availability        enable row level security;
alter table public.recurring_bookings  enable row level security;
alter table public.bookings            enable row level security;
alter table public.payments            enable row level security;
alter table public.punch_cards         enable row level security;
alter table public.settings            enable row level security;

-- ----------------------------------------------------------------------------
-- profiles: כל אחד רואה/עורך את עצמו; אדמין רואה הכל
-- ----------------------------------------------------------------------------
create policy profiles_select_self on public.profiles
  for select using (id = auth.uid() or public.is_admin());

create policy profiles_insert_self on public.profiles
  for insert with check (id = auth.uid());

create policy profiles_update_self on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- services: קריאה לכל מחובר; כתיבה רק לאדמין
-- ----------------------------------------------------------------------------
create policy services_read on public.services
  for select using (auth.role() = 'authenticated');

create policy services_admin_write on public.services
  for all using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- availability: קריאה לכל מחובר; כתיבה רק לאדמין
-- (נעילת held/booked נעשית דרך Edge Function עם service_role)
-- ----------------------------------------------------------------------------
create policy availability_read on public.availability
  for select using (auth.role() = 'authenticated');

create policy availability_admin_write on public.availability
  for all using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- bookings: לקוחה רואה את שלה; אדמין הכל.
-- יצירת הזמנה נעשית דרך Edge Function (service_role) יחד עם התשלום,
-- לכן אין policy INSERT ללקוח. ביטול ע"י לקוחה = UPDATE מוגבל.
-- ----------------------------------------------------------------------------
create policy bookings_select_own on public.bookings
  for select using (client_id = auth.uid() or public.is_admin());

create policy bookings_admin_write on public.bookings
  for all using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- payments: לקוחה רואה את שלה (דרך booking); כתיבה רק service_role/אדמין
-- ----------------------------------------------------------------------------
create policy payments_select_own on public.payments
  for select using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = payments.booking_id and b.client_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- recurring_bookings: לקוחה רואה/יוצרת את שלה; אדמין הכל
-- ----------------------------------------------------------------------------
create policy recurring_select_own on public.recurring_bookings
  for select using (client_id = auth.uid() or public.is_admin());

create policy recurring_insert_own on public.recurring_bookings
  for insert with check (client_id = auth.uid());

create policy recurring_admin_write on public.recurring_bookings
  for all using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- punch_cards: לקוחה רואה את שלה; כתיבה רק אדמין/service_role
-- ----------------------------------------------------------------------------
create policy punch_cards_select_own on public.punch_cards
  for select using (client_id = auth.uid() or public.is_admin());

create policy punch_cards_admin_write on public.punch_cards
  for all using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- settings: קריאה לכל מחובר (מחירון/פרטי טל); כתיבה רק אדמין
-- ----------------------------------------------------------------------------
create policy settings_read on public.settings
  for select using (auth.role() = 'authenticated');

create policy settings_admin_write on public.settings
  for all using (public.is_admin()) with check (public.is_admin());
