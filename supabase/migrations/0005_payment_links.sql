-- ============================================================================
-- טל פילאטיס — קישורי תשלום ידניים (bit / paybox)
-- ----------------------------------------------------------------------------
-- פתרון ביניים עד אינטגרציית Grow: טל מדביקה כאן קישור תשלום ידני לכל
-- שילוב שירות+סכום+ספק. הלקוחה לוחצת → נפתח האפליקציה של bit עם טל כמקבל
-- והסכום מוכן. אין חיוב/אישור אוטומטי — טל מאמתת ידנית.
--
-- ⚠️ לא לקודד קישורים בקוד. מאוחסן ב-settings תחת המפתח 'payment_links'.
-- מבנה המפתחות: <slug>_<amount>_<provider>_url. ערך null = "עדיין לא הוגדר".
-- idempotent + on conflict do nothing כדי לא לדרוס קישורים שטל כבר הזינה.
-- ============================================================================
insert into public.settings (key, value) values
  ('payment_links', jsonb_build_object(
    'mat_180_bit_url',          null,
    'equipment_220_bit_url',    null,
    'rehab_220_bit_url',        null,
    'mat_180_paybox_url',       null,
    'equipment_220_paybox_url', null,
    'rehab_220_paybox_url',     null
  ))
on conflict (key) do nothing;
