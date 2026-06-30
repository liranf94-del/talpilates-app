-- ============================================================================
-- טל פילאטיס — תיקון ניהולי: החזרת שיעור לכרטיסייה
-- ----------------------------------------------------------------------------
-- ה-MVP כבר כולל `punch_card_usages.restored_at` (0013). מוסיפים רק תיעוד מי
-- ביצע את ההחזרה וסיבה אופציונלית. ההחזרה עצמה נעשית דרך Edge Function
-- `restore-punch-card-usage` (admin בלבד), שמסמן restored_at ומחזיר שיעור ל-remaining.
-- ⚠️ additive ו-idempotent. לא לערוך מיגרציות קודמות.
-- ============================================================================
alter table public.punch_card_usages
  add column if not exists restored_by uuid references public.profiles(id),
  add column if not exists restore_reason text;
