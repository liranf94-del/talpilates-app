-- ============================================================================
-- טל פילאטיס — מחזור חיי שיעור (פעולות אדמין מהיומן)
-- ----------------------------------------------------------------------------
-- טל מסמנת שיעור כ-הושלם / אי-הגעה / ביטול ע"י טל. הסטטוסים
-- completed/no_show/cancelled כבר מותרים ב-bookings (CHECK ב-0001) — מוסיפים רק
-- חותמות זמן + הערת פעולה. ביטול ע"י טל מסומן ב-cancelled_by='admin' +
-- cancellation_type='admin' (fee 0), בשונה מביטול מאוחר של לקוחה.
-- ⚠️ additive ו-idempotent.
-- ============================================================================
alter table public.bookings
  add column if not exists completed_at timestamptz,
  add column if not exists no_show_at timestamptz,
  add column if not exists admin_action_note text;
