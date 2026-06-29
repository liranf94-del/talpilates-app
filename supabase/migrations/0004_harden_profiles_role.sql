-- ============================================================================
-- טל פילאטיס — חיזוק profiles: מניעת הסלמת הרשאות (role escalation)
-- ----------------------------------------------------------------------------
-- הבעיה: מדיניות profiles_update_self (0002) בודקת רק id = auth.uid(),
-- בלי שום הגנה על עמודת role — ולכן לקוחה מחוברת יכולה להריץ
-- profiles.upsert({ role: 'admin' }) ולהפוך לאדמין, מה שפותח את כל מדיניות
-- ה-admin. RLS לא יכול להשוות OLD מול NEW, אז ההגנה נעשית ב-BEFORE UPDATE trigger.
--
-- ⚠️ אסור לערוך את 0001/0002/0003 (כבר רצו). זו מיגרציה חדשה ו-idempotent.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- פונקציית שמירה: משתמש רגיל (authenticated/anon) לא יכול לשנות role או
-- internal_notes של עצמו. אם ניסה — הערכים מוחזרים בשקט לערך הקודם (no-op),
-- כך שאין קריסה של זרימות לגיטימיות, וניסיון ההסלמה פשוט לא תופס.
--
-- חשוב: SECURITY INVOKER (ברירת מחדל — לא DEFINER!) כדי ש-current_user ישקף את
-- התפקיד האמיתי של הקורא. ב-Supabase PostgREST עושה SET ROLE לפי המפתח:
--   • לקוח מחובר  → current_user = 'authenticated'
--   • אנונימי     → current_user = 'anon'
--   • service_role (Edge Function) → current_user = 'service_role'  → מותר
--   • SQL Editor / מיגרציות         → current_user = 'postgres'      → מותר
-- כלומר רק role-ים של לקוח ('authenticated'/'anon') ושאינם אדמין — מוגבלים.
-- ----------------------------------------------------------------------------
create or replace function public.guard_profile_privileged_columns()
returns trigger
language plpgsql
-- SECURITY INVOKER במכוון (בלי security definer)
set search_path = public, pg_temp
as $$
begin
  -- נתיב מורשה: תפקיד DB שאינו לקוח (service_role / postgres / supabase_admin),
  -- או אדמין מחובר אמיתי — רשאים להקצות/לשנות role.
  if current_user not in ('authenticated', 'anon') or public.is_admin() then
    return new;
  end if;

  -- נתיב לקוח רגיל: שומרים על עמודות מוגנות כפי שהיו (no-op על ניסיון שינוי).
  if new.role is distinct from old.role then
    new.role := old.role;                       -- מניעת הסלמת הרשאות
  end if;
  if new.internal_notes is distinct from old.internal_notes then
    new.internal_notes := old.internal_notes;   -- הערות פנימיות של טל בלבד
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- חיבור ה-trigger ל-UPDATE על profiles (idempotent)
-- ----------------------------------------------------------------------------
drop trigger if exists profiles_guard_privileged_columns on public.profiles;

create trigger profiles_guard_privileged_columns
  before update on public.profiles
  for each row
  execute function public.guard_profile_privileged_columns();
