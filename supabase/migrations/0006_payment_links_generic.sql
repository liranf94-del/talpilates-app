-- ============================================================================
-- טל פילאטיס — קישור ביט גנרי (fallback)
-- ----------------------------------------------------------------------------
-- מוסיף מפתח 'bit_url' כללי ל-payment_links, שמשמש כברירת מחדל כשאין קישור
-- ספציפי לשירות+סכום (<slug>_<amount>_bit_url). תשלום מראש בביט הוא אופציונלי
-- ומנותק לגמרי ממצב ההזמנה — אין רשומות תשלום ואין שינוי סטטוס.
--
-- ⚠️ לא לקודד קישורים בקוד. non-destructive: שומר על כל הקישורים שטל כבר הזינה,
-- מוסיף 'bit_url' רק אם חסר. idempotent.
-- ============================================================================
insert into public.settings (key, value) values
  ('payment_links', jsonb_build_object(
    'bit_url',               null,
    'mat_180_bit_url',       null,
    'equipment_220_bit_url', null,
    'rehab_220_bit_url',     null
  ))
on conflict (key) do update
  set value = jsonb_build_object('bit_url', null) || settings.value;
