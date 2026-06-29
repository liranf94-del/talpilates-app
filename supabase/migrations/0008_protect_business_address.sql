-- ============================================================================
-- טל פילאטיס — הגנה על הכתובת הפרטית של טל (סגירת פרצת פרטיות)
-- ----------------------------------------------------------------------------
-- בעיה: מדיניות settings_read (0002) מתירה לכל משתמש מחובר לקרוא את כל שורות
-- settings — כולל settings.business שמכיל את הכתובות המדויקות והטלפון של טל.
-- כלומר לקוחה יכלה לשלוף את הכתובת מה-API לפני אישור, בניגוד לעיקרון
-- "הכתובת נחשפת רק אחרי אישור".
--
-- פתרון: מפרידים את השדות הפרטיים למפתח admin-only `business_private`,
-- מנקים אותם מ-`business` הציבורי, ומהדקים את ה-RLS. חשיפת כתובת ללקוחה
-- מאושרת נעשית רק דרך Edge Function `get-tal-address` (service_role) שמאמת
-- בעלות + status='approved'.
--
-- ⚠️ non-destructive ו-idempotent. לא לערוך מיגרציות קודמות.
-- ============================================================================

-- 1) העתקת השדות הפרטיים למפתח admin-only (לפני הניקוי, כדי לשמר ערכים)
insert into public.settings (key, value)
select 'business_private', jsonb_build_object(
  'oranit_address',    value -> 'oranit_address',
  'kfar_yona_address', value -> 'kfar_yona_address',
  'phone',             value -> 'phone'
)
from public.settings
where key = 'business'
on conflict (key) do nothing;

-- 2) ניקוי השדות הפרטיים מהשורה הציבורית business (נשאר name/owner בלבד)
update public.settings
set value = value - 'oranit_address' - 'kfar_yona_address' - 'phone'
where key = 'business';

-- 3) הידוק RLS: business_private נקרא ע"י admin בלבד; שאר ה-settings כרגיל
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings
  for select using (
    auth.role() = 'authenticated'
    and (key <> 'business_private' or public.is_admin())
  );
