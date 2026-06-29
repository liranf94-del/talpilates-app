-- ============================================================================
-- טל פילאטיס — מעקב ביטולים (מדיניות 24 שעות)
-- ----------------------------------------------------------------------------
-- ביטול עד 24 שעות לפני השיעור = חינם. ביטול מאוחר יותר = חיוב מלא, אך השיעור
-- עדיין מסומן cancelled והסלוט משוחרר. רושמים את פרטי הביטול כדי שטל תדע
-- שהלקוחה עדיין חייבת את עלות השיעור.
-- ⚠️ additive ו-idempotent. לא לערוך מיגרציות קודמות.
-- ============================================================================
alter table public.bookings
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by text,             -- 'client' | 'admin'
  add column if not exists cancellation_type text,        -- 'free' | 'late'
  add column if not exists cancellation_note text,
  add column if not exists cancellation_fee_amount numeric;
