-- ============================================================================
-- טל פילאטיס — נתוני זרע (סעיף 9, משימה 7)
-- ⚠️ מחירים = ערכי ברירת מחדל לעדכון מול טל (שאלה פתוחה 1, סעיף 14).
-- idempotent: אפשר להריץ שוב בלי כפילויות.
-- ============================================================================

insert into public.services (slug, name, duration_min, base_price, location_mode, sort_order)
values
  ('mat',       'פילאטיס מזרן',    50, 180, 'tal_oranit_or_home', 1),
  ('equipment', 'פילאטיס מכשירים', 50, 220, 'tal_kfar_yona',      2),
  ('rehab',     'פילאטיס שיקומי',  50, null, 'consult',           3)
on conflict (slug) do update set
  name = excluded.name,
  duration_min = excluded.duration_min,
  base_price = excluded.base_price,
  location_mode = excluded.location_mode,
  sort_order = excluded.sort_order;

-- ----------------------------------------------------------------------------
-- הגדרות מערכת (key-value)
-- ----------------------------------------------------------------------------
insert into public.settings (key, value) values
  ('business', jsonb_build_object(
    'name', 'טל פילאטיס',
    'owner', 'טל הראל',
    -- ⚠️ הכתובת המדויקת נחשפת ללקוחה רק אחרי אישור (סעיף 2/11) — לא מציגים אותה ב-UI הציבורי.
    'kfar_yona_address', 'לעדכון מול טל',
    'oranit_address', 'לעדכון מול טל',
    'phone', 'לעדכון מול טל'
  )),
  ('pricing', jsonb_build_object(
    'home_surcharge', 0,              -- ⚠️ תוספת "אצלך בבית" — שאלה פתוחה 4
    'service_areas', jsonb_build_array('אורנית', 'כפר יונה')  -- ⚠️ יישובים בשירות — שאלה פתוחה 4
  )),
  ('policy', jsonb_build_object(
    'decide_window_hours', 72,        -- חלון אישור/אי-מענה
    'min_hours_before_class', 6,      -- המוקדם מביניהם
    'cancel_window_hours', 24         -- ⚠️ מדיניות ביטול — לאישור טל
  ))
on conflict (key) do nothing;
