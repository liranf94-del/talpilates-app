-- ============================================================================
-- טל פילאטיס — Phase A: מודל "הזמנה מיידית" (confirm-on-book)
-- ----------------------------------------------------------------------------
-- שיעור רגיל מתוך זמינות שפורסמה הופך מיד למאושר (approved + booked), בלי אישור.
-- pending נשאר רק למקרים מיוחדים — כרגע: שיעור שיקומי (תיאום טלפוני עם טל).
--
-- שינויי נתונים בלבד + עמודה אחת (requires_approval). non-destructive, idempotent.
-- מחירון (catalog) מעודכן: מזרן 180 (בית 220), מכשירים 250, שיקומי 250.
-- ============================================================================

-- דגל: האם השירות דורש אישור ידני (pending) במקום אישור מיידי
alter table public.services
  add column if not exists requires_approval boolean not null default false;

-- מחירים מעודכנים + שיקומי הופך לשיעור בכפר יונה הדורש תיאום טלפוני
update public.services set base_price = 250 where slug = 'equipment';
update public.services
  set base_price = 250,
      location_mode = 'tal_kfar_yona',
      requires_approval = true
  where slug = 'rehab';

-- שיעור עד הבית = 220 (180 + 40). מוצג ללקוחה כמחיר אחד, בלי "תוספת נסיעה".
update public.settings
  set value = value || jsonb_build_object('home_surcharge', 40)
  where key = 'pricing';
