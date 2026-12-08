# טל פילאטיס — אפליקציית הזמנות ותשלומים

PWA להזמנת שיעורי פילאטיס פרטיים אצל טל הראל. עברית מלאה, RTL, mobile-first.
‎₪0 עלות קבועה — רק עמלת עסקה ב-Grow.

> סטטוס: **Phase 0 — תשתית** ✅ הושלמה. Phase 1 (זרימת הזמנה, תשלום, אישורים) בהמשך.

## v3 — שלב 1 (עיצוב ומעטפת)

האפיון: `docs/SPEC-app-v3.md` · הדמיות: `docs/design/`.

- **עיצוב:** tokens ופונט מערכת ב-`src/index.css`, לוגו/favicon/אייקוני PWA מ-`public/brand/tal-badge.png`.
- **ניווט:** מובייל — כותרת עליונה + סרגל זכוכית. מחשב (טל, `lg`) — סרגל צד. מתאמנת במחשב — ממשק מובייל ממורכז.
- **רכיבים:** רכיבי סעיף 2.5 ב-`src/components/ui/` (תצוגה בלבד; יחוברו לנתונים בשלבים 2–3).
- **כניסה:** `/admin/login` לניהול. מי שלא מחוברת ונכנסת לקישור (למשל `/book?service=equipment`) חוזרת אליו אחרי הכניסה. היעד נשמר ב-localStorage לשעה, כך שקישור כניסה שנפתח בדפדפן אחר יוביל לעמוד הבית.

## v3 — שלב 2 (הדשבורד של טל)

- דשבורד בנייד ובמחשב: השיעור הבא, חובות, כרטיסיות שעומדות להסתיים, שיעורי היום ורשימת "לטיפול".
- "התקיים" מהדשבורד, עם הודעה על ניכוי מפגש או תשלום (`LessonActionsSheet`, משותף עם היומן).
- "פתוח להזמנה עד" ופתיחת מועדים (`generate-availability`).
- שיתוף שעות פנויות בוואטסאפ עם קישור `/book?service=…` (ולמזרן גם `&location=…`).
- זמן נסיעה: מוצג אם קיימת שורת `settings.travel_buffer_min` (מספר דקות). עדיין לא הוגדרה.

**פריסה נדרשת:** `supabase functions deploy admin-update-booking-status`
(בלי זה הסימון עובד, אבל ההודעה לא תפרט ניכוי או תשלום). אין מיגרציות בשלב הזה.
- עיצוב מחודש: צד הניהול בשחור־לבן בטלפון ובמחשב (`admin-theme`), כתום רק למה שדורש טיפול. בדשבורד נוספו פציעות והערה אחרונה לשיעור הבא, הכנסות החודש, תפוסה שבועית ומחר.
- הדשבורד מחולק לאזורים: הכנסות, חובות, שיעורים, מתאמנות, היום, לטיפול, מי חייבת, לשמור על קשר, 7 ימים. עבודה בקליניקות (`0025_clinics.sql`): נספרת מיומן Google לפי שם הקליניקה בכותרת האירוע. דורש הרצת המיגרציה ופריסת `sync-calendar-busy`.

## v3 — שלב 3 (בית המתאמנת)

- בית: הודעה מטל בשורה אחת, כרטיס השיעור הקרוב (ביטול, החלפת מועד בוואטסאפ עד שלב 7, ניווט, יומן), הכרטיסייה ושעות פנויות.
- `/book?service=&location=&slot=<availability id>` קופץ לסיכום (או להצהרת בריאות / כתובת אם חסרות).
- "ביטול בחינם עד" מחושב ב-`src/lib/cancellation.ts`. שרת: `_shared/time.ts` (שעון ישראל, קיץ וחורף).
- הוראות הגעה: טל עורכת בהגדרות (`business_private.{oranit,kfar_yona}_directions`, בלי מיגרציה), מוצגות דרך `get-tal-address`. בביקור בית פרטי ההגעה נשמרים בתוך `bookings.notes`.

**פריסה נדרשת, לפני מיזוג:**
`supabase functions deploy cancel-booking create-booking admin-update-booking-status get-tal-address`

## v3 — שלב 4 (יומן וביטול יום)

- יומן: בנייד פס ימים וקפיצה לתאריך; במחשב גריד שבועי, צבע לכל מיקום, קו שעה נוכחית ופאנל פרטים.
- ביטול יום שלם: בלי חיוב ובלי ניכוי, המועדים נחסמים, מייל עם שלוש הצעות וטיוטות וואטסאפ.
- ביטול החסימה ב"זמינות" לא פותח מחדש מועדים שכבר נחסמו.

**פריסה נדרשת, לפי הסדר:** להריץ את `supabase/migrations/0018_cancel_day.sql`, ואז
`supabase functions deploy admin-cancel-day create-booking`. רק אחר כך למזג (המיזוג ל-main פורס את הממשק).

## v3 — שלב 5 (חבילות ושיעור קבוע)

- מסך חבילות אחד: ממתינות לאישור / פעילות / הסתיימו, הקצאת חבילה, "פג תוקף · X שיעורים לא נוצלו".
- הקפאה: מאריכה את `expires_at` במספר ימי ההקפאה, בלי מגבלת ימים (עד שנה). שיעור שמתקיים בזמן הקפאה עדיין מנוכה.
- שיעור קבוע (טל בלבד): הזמנות 4 שבועות קדימה כשיש מועד פתוח. ביטול שיעור בודד לא יוצר אותו מחדש. בקשה מצד המתאמנת לא נבנתה.
- "לטיפול": כרטיסייה עם מפגש אחד או שתוקפה מסתיים בשבועיים.

**פריסה נדרשת, לפי הסדר:** להריץ את `supabase/migrations/0019_packages_v3.sql` (אם עולה אזהרה על pg_cron, להפעיל את ההרחבה ולהריץ שוב), ואז
`supabase functions deploy admin-packages generate-availability`. רק אחר כך למזג.

## v3 — שלב 6 (התראות)

- **התקנה והרשאה:** כרטיס "התראות בטלפון" בפרופיל ובהגדרות, ושורת הצעה בבית. באייפון מוסבר קודם איך מוסיפים למסך הבית. התנתקות מבטלת את ההתראות במכשיר.
- **תזכורות** (`send-reminders`, כל שעה): ערב לפני (18:00) ו/או בבוקר (07:00) לפי ההגדרה של טל, ב-Push ובמייל. כל תזכורת פעם אחת.
- **חידוש:** כשנשאר מפגש אחד בכרטיסייה. **יום הולדת:** שדה רשות בפרופיל, Push לטל ופריט ב"לטיפול" עם טיוטת וואטסאפ.
- **"לא הגיעה":** ב"לטיפול", מי שהשיעור האחרון שהתקיים אצלה לפני 14 עד 90 יום ואין לה שיעור קדימה.

**פריסה נדרשת, לפי הסדר:**

1. מפתחות: `npx web-push generate-vapid-keys` (פעם אחת; החלפה מבטלת את כל המנויים).
2. Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:…`), `CRON_SECRET`. למייל גם `RESEND_API_KEY` ו-`NOTIFICATION_FROM_EMAIL`.
3. `supabase functions deploy send-reminders --no-verify-jwt`
4. ב-SQL Editor: `select vault.create_secret('<CRON_SECRET>', 'cron_secret');` ואז `0020_notifications.sql`.
5. ב-Cloudflare Pages: משתנה `VITE_VAPID_PUBLIC_KEY` (אותו מפתח ציבורי) ובנייה מחדש. בלעדיו כרטיס ההתראות מוסתר.

## v3 — שלב 7 (החלפת מועד ורשימת המתנה)

- **החלפת מועד** מהבית ומ"השיעורים שלי": אותו שירות ומיקום, בלי חיוב. פחות מ-24 שעות לשיעור מאושר חסום. מייל לטל ולמתאמנת ו-Push לטל. שיעור קבוע שהוזז לא נוצר מחדש באותו שבוע.
- **"עדכנו אותי אם מתפנה"** משלב בחירת המועד: טווח ימים ושעות, עד 5 בקשות. `waitlist-notify` רצה כל 5 דקות (07:00–22:00) ומודיעה לפי סדר ההרשמה, גם על מועדים חדשים. הבקשה נסגרת כשמזמינים מועד מתאים.

**פריסה נדרשת, לפי הסדר:** להריץ את `supabase/migrations/0021_reschedule_waitlist.sql`, ואז
`supabase functions deploy reschedule-booking` ו-`supabase functions deploy waitlist-notify --no-verify-jwt`. רק אחר כך למזג.

## v3 — שלב 8 (מקצועי)

- **טל:** אחרי "התקיים" שדה "מה עבדנו היום". בכרטיס הלקוחה: ציר הסיכומים, תרגילים לבית, תזכורת מעקב (מופיעה ב"לטיפול" ביום שלה) ושאלון ההיכרות (גם בפרטי השיעור ביומן).
- **מתאמנת:** "התרגילים שלי" בתפריט, שאלון קצר לפני ההזמנה הראשונה, עדכון הצהרת בריאות אחרי שנה, ו"X שיעורים החודש" על הכרטיסייה.
- שיעור ניסיון הוא ההזמנה הראשונה עם שאלון. אין שירות או מחיר נפרדים. העמודה `health_reviewed_at` מהאפיון לא נדרשה.

**פריסה נדרשת:** להריץ את `supabase/migrations/0022_professional.sql` ואז למזג. אין Edge Functions חדשות.

## v3 — שלב 9 (צמיחה ודוחות)

- **דוח חודשי** (`/admin/report`): שיעורים לפי מיקום ושירות, אי הגעה, ביטולים מאוחרים, כספים, מקור ההרשמות החדשות, וייצוא CSV.
- **יומן באייפון:** הגדרות ← יצירת קישור ← "הוספה ליומן" (ICS פרטי; החלפת הקישור מבטלת את הישן).
- **לידים:** `utm_source/medium/campaign`, `lp` (עמוד נחיתה) ו-`ref` נשמרים בכניסה הראשונה ונכתבים בהרשמה. האתר צריך להעביר אותם בקישורי ההזמנה.
- **ביקורת בגוגל:** אחרי 5 שיעורים, רק כשמוגדר קישור בהגדרות. **הביאי חברה:** בתפריט המתאמנת; אחרי שיעור ראשון של החברה מופיע ב"לטיפול".

**פריסה נדרשת:** להריץ את `supabase/migrations/0023_growth.sql`, לפרוס את `admin-calendar-feed` עם `--no-verify-jwt`, ואז למזג.

## זמנים תפוסים מ-Google Calendar

- **הגדרות ← "זמנים תפוסים מ־Google Calendar":** מדביקים את הכתובת הסודית בפורמט iCal (אפשר כמה יומנים). הכתובת נשמרת ב-`calendar_sources` (admin בלבד).
- `sync-calendar-busy` רצה כל חצי שעה (pg_cron) ובכל לחיצה על "סנכרון עכשיו". אירוע "עסוק" סוגר מועדים פתוחים שחופפים לו ב-60 הימים הקרובים, כולל `travel_buffer_min` לפני ואחרי. אירוע "פנוי", מבוטל או של יום שלם לא סוגר.
- מועד שנסגר כך (`status='blocked'`, `calendar_busy=true`) נפתח שוב כשהאירוע נמחק או כשהיומן מוסר. שיעור שכבר נקבע לא מתבטל, ומופיע ב"לטיפול" כ"התנגשות ביומן".
- אם יומן אחד לא נקרא, הסנכרון לא משנה כלום. מועדים חדשים שנפתחים נסגרים בסנכרון הבא.

**פריסה נדרשת:** להריץ את `supabase/migrations/0024_calendar_busy.sql`, לפרוס את `sync-calendar-busy` עם `--no-verify-jwt`, ואז למזג.

## סטאק

- **Frontend/PWA:** Vite + React 19 + TypeScript + Tailwind v4 + `vite-plugin-pwa`
- **Backend:** Supabase (Postgres + Auth + Edge Functions) — ראה `supabase/`
- **אירוח:** Cloudflare Pages (מתיר שימוש מסחרי בחינם)
- **תשלומים:** Grow (Phase 1)

## הרצה מקומית

```bash
npm install
cp .env.example .env.local   # מלא VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm run dev
```

האפליקציה תרוץ ב-http://localhost:5173. בלי מפתחות Supabase מסך הכניסה ייטען
אך ההתחברות תושבת (מוצגת אזהרה).

## סקריפטים

| פקודה | פעולה |
|---|---|
| `npm run dev` | שרת פיתוח |
| `npm run build` | בנייה (`tsc -b && vite build`) → `dist/` |
| `npm run preview` | תצוגת ה-build |
| `npm run lint` | oxlint |

## Supabase

```bash
# התקנת ה-CLI (פעם אחת): https://supabase.com/docs/guides/cli
supabase link --project-ref <ref>
supabase db push          # מריץ את supabase/migrations/*
```

מיגרציות:
- `0001_init.sql` — סכמה מלאה (סעיף 5 בתוכנית)
- `0002_rls.sql` — Row Level Security על כל טבלה
- `0003_seed.sql` — 3 שירותים + הגדרות (⚠️ מחירים placeholder לעדכון מול טל)
- `0004_harden_profiles_role.sql` — trigger שמונע role-escalation ב-profiles
- `0005_payment_links.sql` / `0006_payment_links_generic.sql` — `settings.payment_links` לקישורי ביט (null = לא הוגדר; לא לקודד קישורים)
- `0007_availability_rules.sql` — `availability_rules` (תבנית שבועית) + `availability_blocks` (חסימת תאריכים) + RLS admin-only
- `0008_protect_business_address.sql` — מעביר את הכתובת/טלפון הפרטיים של טל ל-`settings.business_private` (admin-only RLS) ומהדק את `settings_read` (ראה "מודל פרטיות")
- `0009_booking_expired_at.sql` — מוסיף `bookings.expired_at` (הסטטוס `expired` כבר מותר ב-0001)
- `0010_confirm_on_book.sql` — מודל הזמנה מיידית: `services.requires_approval` (שיקומי=true), מחירים (מכשירים 250, שיקומי 250 בכפר יונה), `pricing.home_surcharge=40` (בית=220)
- `0011_cancellation_tracking.sql` — עמודות ביטול ב-`bookings`: `cancelled_at/cancelled_by/cancellation_type/cancellation_note/cancellation_fee_amount` (מדיניות 24ש')
- `0012_lesson_lifecycle.sql` — `bookings.completed_at/no_show_at/admin_action_note` (פעולות אדמין מהיומן)
- `0013_packages.sql` — `plans` (קטלוג) + הרחבת `punch_cards` (plan_id/expires_at/status/…) + `punch_card_usages` (ניצול, UNIQUE booking_id) + RLS + seed מחירון
- `0014_usage_restore.sql` — `punch_card_usages.restored_by/restore_reason` (תיקון ניהולי — החזרת שיעור לכרטיסייה)

**הגדרת אדמין (טל):** אחרי שטל נרשמת, להריץ ב-SQL editor:
```sql
update public.profiles set role = 'admin' where email = '<המייל של טל>';
```

### ⚠️ מיילים של Supabase Auth — חובה לפני production

כרגע מיילי ההתחברות (Magic Link) נשלחים דרך ברירת המחדל של Supabase: **באנגלית**
ומכתובת גנרית של Supabase, עם מגבלת קצב נמוכה. **לפני עלייה ל-production:**

1. **תרגום התבניות לעברית + RTL** — Dashboard → Authentication → Email Templates.
   להתאים את כל התבניות (Magic Link, Confirm signup, Invite, Change email, Reset
   password) לעברית, בנימה של "טל פילאטיס", עם `dir="rtl"` ב-HTML.
2. **הגדרת SMTP מותאם** — Dashboard → Project Settings → Authentication → SMTP.
   לחבר ספק (למשל **Resend**, שכבר בתוכנית) כדי שהמיילים יישלחו מ-
   `טל פילאטיס <noreply@talpilates.co.il>` ולא מכתובת ברירת המחדל של Supabase.
   ה-SMTP המובנה מוגבל בקצב ולא מתאים לשימוש מסחרי.

### Edge Functions

`supabase/functions/` — לוגיקת שרת עם service_role (עוקף RLS). כל שינוי כספי/סטטוס
עובר רק כאן, לעולם לא מהדפדפן.

- **`create-booking`** — מודל **הזמנה מיידית**. שירות רגיל → מאשר מיד
  (`booking.status='approved'`, `availability='booked'`); שירות עם
  `requires_approval` (שיקומי) → `pending`+`held` לתיאום ידני. גוזר
  client_id/amount/location/status בשרת, נועל סלוט אטומית, מחזיר `{ id, status }`.
  שולח מייל: רגיל → "שיעור חדש נקבע" לטל + "השיעור שלך נקבע" ללקוחה; מיוחד →
  "בקשת שיעור חדשה" לטל. **אין** רשומות תשלום. (החליף את `create-booking-request`.)
- **`decide-booking`** — טל מאשרת/דוחה בקשה. מאמתת `role='admin'` **בשרת**.
  אישור → booking `approved` + `approved_at`, availability `booked`. דחייה →
  booking `declined`, availability חוזר ל-`open`. מחזירה `{ booking }`. אחרי
  העדכון — שולחת **מייל ללקוחה** (אושר / לא אושר; ראה "התראות מייל").
- **`cancel-booking`** — לקוחה מבטלת שיעור משלה (`approved` או `pending`, עתידי).
  **מדיניות 24ש':** מעל 24ש' לפני (או pending) → `cancellation_type='free'`, fee 0;
  פחות מ-24ש' לשיעור מאושר → `'late'` + `cancellation_fee_amount=amount` (השיעור
  מחויב במלואו). בכל מקרה booking→`cancelled` + הסלוט משוחרר (`held/booked → open`)
  + נרשמים פרטי הביטול + מייל "שיעור בוטל" לטל. בלי גבייה/החזר בפועל.
- **`get-tal-address`** — מחזיר את הכתובת המדויקת של טל ללקוחה **רק** למיקום
  שבו יש לה שיעור `approved`. קורא את `settings.business_private` (admin-only),
  מאמת בעלות+אישור בשרת. מחזיר `{ addresses: { tal_oranit?, tal_kfar_yona? } }`.
- **`expire-stale-bookings`** — שחרור בקשות תקועות (maintenance). מוצא bookings
  `pending` שעבר להן `decide_deadline` (או 48ש' מ-`created_at` כ-fallback) →
  booking `expired` + availability חוזר ל-`open`. **idempotent** (guard על
  pending/held), לא נוגע ב-approved/declined/cancelled. הרשאה: header
  `x-cron-secret` = `CRON_SECRET`, או JWT של admin. מחזיר
  `{ expired_count, released_slots_count, skipped_count }`. ראה "תזמון".
> **כרטיסיות (Phase B):** `admin-update-booking-status` (complete/no_show) ו-
> `cancel-booking` (late) מנכים שיעור מכרטיסייה דרך העזר המשותף
> `supabase/functions/_shared/balance.ts` (`recordLessonUsage`) — מתאים לפי
> שירות+מיקום, idempotent דרך `UNIQUE(booking_id)`, ולא מפיל אם אין כרטיסייה.
> **לאחר 0013 — לפרוס מחדש את שתי הפונקציות.**

- **`restore-punch-card-usage`** — תיקון ניהולי (admin בלבד): מחזיר שיעור שנוכה
  בטעות. מסמן `restored_at/restored_by/restore_reason` (guard מונע החזרה כפולה),
  `remaining += 1` עד `total`, ומחזיר כרטיסייה מ-`used_up` ל-`active` אם לא פגה.
  מחזיר `{ usage, card }`.
- **`admin-update-booking-status`** — טל מנהלת מחזור חיי שיעור מהיומן. מאמתת
  `role='admin'` בשרת; רק שיעור `approved` ניתן לעדכון. `complete`→`completed`+
  `completed_at`; `no_show`→`no_show`+`no_show_at`; `admin_cancel`→`cancelled`
  (`cancelled_by='admin'`, `cancellation_type='admin'`, fee 0) + שחרור הסלוט אם
  עתידי + מייל "השיעור בוטל" ללקוחה. מחזירה `{ booking }`.
- **`generate-availability`** — admin בלבד. יוצר סלוטים ב-`availability` מתוך
  `availability_rules` ל-30 הימים הקרובים (מחר והלאה). מדלג על סלוטים קיימים
  ועל תאריכים ב-`availability_blocks`, לא נוגע ב-booked/held. מחזיר סיכום
  `{ created, skipped_existing, skipped_blocked }`.

  > ⚠️ עודכן — להריץ מחדש `supabase functions deploy generate-availability`.

**פריסה (deploy):**
```bash
supabase functions deploy create-booking          # החליף את create-booking-request
supabase functions deploy decide-booking
supabase functions deploy cancel-booking
supabase functions deploy admin-update-booking-status
supabase functions deploy restore-punch-card-usage
supabase functions deploy get-tal-address
supabase functions deploy generate-availability
# verify_jwt נשאר ON (ברירת מחדל) — הפלטפורמה דורשת JWT תקין לפני שהקוד רץ.

# maintenance — נפרס עם --no-verify-jwt כדי שתזמון יוכל לקרוא עם x-cron-secret:
npx supabase@latest secrets set CRON_SECRET=$(openssl rand -hex 24)
supabase functions deploy expire-stale-bookings --no-verify-jwt
```

**Secrets נדרשים:** *אין צורך להגדיר ידנית.* `SUPABASE_URL` ו-
`SUPABASE_SERVICE_ROLE_KEY` מוזרקים אוטומטית לכל Edge Function ב-Supabase.
(אל תחשוף את ה-service role key בדפדפן — הוא נשאר רק בפונקציה.)

### התראות מייל (Resend)

עזר משותף `supabase/functions/_shared/notify.ts` שולח מיילים דרך **Resend**. אם
המפתחות לא מוגדרים — **מדלג על השליחה** (לוג בשרת בלבד) ולעולם לא מפיל את הפעולה.

**מתי נשלח מייל:**
- **`create-booking-request`** → מייל **לטל** (`ADMIN_NOTIFICATION_EMAIL`): "בקשת שיעור חדשה התקבלה", עם פרטי הבקשה וכפתור "צפייה בבקשה".
- **`decide-booking`** → מייל **ללקוחה** (לכתובת מ-`profiles.email`):
  - אישור → "השיעור שלך אושר" — שירות/תאריך/שעה/מיקום + **כתובת מדויקת רק לאחר אישור** (אותו מודל פרטיות כמו `get-tal-address`), כפתור "צפייה בשיעורים שלי".
  - דחייה → "עדכון לגבי בקשת השיעור שלך" — נוסח עדין שמזמין לבחור מועד אחר, כפתור "בחירת מועד אחר".

**Secrets (server-side בלבד, לא נחשפים לדפדפן):**

| secret | מה זה |
|---|---|
| `RESEND_API_KEY` | מפתח ה-API מ-resend.com |
| `NOTIFICATION_FROM_EMAIL` | כתובת השולח (דומיין מאומת ב-Resend), למשל `טל פילאטיס <noreply@talpilates.co.il>` |
| `ADMIN_NOTIFICATION_EMAIL` | המייל של טל (יעד התראת בקשה חדשה) |
| `APP_ADMIN_URL` | בסיס כתובת לקישורי האדמין (למשל "צפייה בבקשה"), למשל `https://app.talpilates.co.il` |
| `CLIENT_APP_URL` | בסיס כתובת לקישורי הלקוחה ("השיעורים שלי"/"בחירת מועד"). אם חסר — נופל ל-`APP_ADMIN_URL` (אותה אפליקציה) |

```bash
npx supabase@latest secrets set RESEND_API_KEY=...
npx supabase@latest secrets set NOTIFICATION_FROM_EMAIL=...
npx supabase@latest secrets set ADMIN_NOTIFICATION_EMAIL=...
npx supabase@latest secrets set APP_ADMIN_URL=...
npx supabase@latest secrets set CLIENT_APP_URL=...
# אחרי הגדרת secrets — לפרוס מחדש את הפונקציות שמשתמשות בהן:
supabase functions deploy create-booking-request
supabase functions deploy decide-booking
```

> הדומיין של `NOTIFICATION_FROM_EMAIL` חייב להיות מאומת ב-Resend, אחרת השליחה תיכשל
> (והפעולה עדיין תצליח — רק בלי מייל).

**בדיקה מהדפדפן (הכי פשוט):** להתחבר לאפליקציה, לעבור את ה-wizard וללחוץ "שליחת
בקשת שיעור". ואז ב-Dashboard → Table Editor:
- `bookings` — שורה חדשה עם `status='pending'`, `client_id` שלך, `amount` נכון.
- `availability` — הסלוט שנבחר עבר ל-`status='held'`.
- ניסיון לקבוע את אותו סלוט פעם שנייה → "המועד הזה כבר נתפס" (409 `slot_taken`).

**בדיקת לוח הניהול (admin):** עם משתמש שהוא `role='admin'` (ראה "הגדרת אדמין"
למעלה) — להיכנס ל-**`/admin`** (או דרך כפתור "ניהול" בעמוד הבית). הבקשות הממתינות
מופיעות; **אישור** → booking `approved` + slot `booked`; **דחייה** → booking
`declined` + slot חוזר ל-`open`. משתמש שאינו admin שמנסה להיכנס ל-`/admin` → מסך
"אין הרשאה".

**בדיקה ב-curl (אופציונלי):** צריך access token של משתמש מחובר — מ-console
בדפדפן באפליקציה:
```js
JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith('-auth-token')))).access_token
```
ואז:
```bash
curl -i -X POST "https://<ref>.supabase.co/functions/v1/create-booking-request" \
  -H "Authorization: Bearer <USER_ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"serviceId":"<service-uuid>","availabilityId":"<open-slot-uuid>","location":"tal_oranit"}'
# → 201 { "id": "...", "status": "pending" }
```

**הרצה מקומית:** `supabase functions serve create-booking-request` (משתמש ב-stack
המקומי של `supabase start`). **לוגים:** `supabase functions logs create-booking-request`.

### מודל פרטיות — הכתובת של טל

הכתובת המדויקת של טל נחשפת ללקוחה **רק אחרי אישור** — ההגנה היא ב-DB/API, לא רק ב-UI:

- **`settings.business`** (ציבורי, נקרא ע"י כל מחובר): שדות לא-רגישים בלבד (`name`, `owner`).
- **`settings.business_private`** (admin בלבד דרך RLS): `oranit_address`, `kfar_yona_address`, `phone`. לקוח רגיל **לא** יכול לקרוא אותו ישירות מה-API.
- חשיפה ללקוחה מאושרת: רק דרך Edge Function **`get-tal-address`** (service_role), שמחזיר כתובת אך ורק למיקום שבו ללקוחה יש שיעור `approved`. `pending`/`declined` → תווית מיקום בלבד, בלי כתובת.
- מסך "השיעורים שלי" כבר לא קורא `settings.business` — הוא מבקש את הכתובת מהנתיב המאומת.

### תזמון `expire-stale-bookings`

לא חובה להגדיר תזמון מיד — אפשר להריץ ידנית. הפונקציה idempotent, אז בטוח להריץ
שוב ושוב. הרצה ידנית (אחרי `secrets set CRON_SECRET` ו-deploy עם `--no-verify-jwt`):

```bash
curl -i -X POST "https://<ref>.functions.supabase.co/expire-stale-bookings" \
  -H "x-cron-secret: <CRON_SECRET>"
# → { "expired_count": N, "released_slots_count": N, "skipped_count": 0 }
```

**אפשרויות תזמון אוטומטי (לבחירה בהמשך):**
- **Supabase Scheduled Functions / `pg_cron`** — לתזמן קריאת HTTP ל-Edge Function (למשל כל שעה) עם header `x-cron-secret`.
- **GitHub Actions** — workflow עם `schedule: cron` שמריץ את ה-`curl` למעלה (ה-`CRON_SECRET` כ-repo secret). דומה ל-keepalive הקיים.
- **שירות cron חיצוני** (Uptime Robot / cron-job.org) — POST לכתובת עם ה-header.

## Cloudflare Pages

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **תת-דומיין:** `app.talpilates.co.il`
- ניתוב SPA + headers מטופלים ב-`public/_redirects` ו-`public/_headers`.

## מניעת השהיית Supabase

פרויקט חינמי נכנס להשהיה אחרי 7 ימי חוסר פעילות. `.github/workflows/supabase-keepalive.yml`
שולח ping כל 3 ימים. דורש GitHub secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY`.

## פעולות הקמה ידניות (לא בקוד)

ראה סעיף 12 בתוכנית הבנייה: חשבון Grow, פרויקט Supabase + Cloudflare, DNS,
מפתחות VAPID + Resend, חיבור יומן גוגל של טל.

## יומן (עיצוב מחודש)

- נייד: שבוע עם נקודה לכל שיעור, סדר יום עם נסיעות ו"עכשיו", החלקה בין ימים ושבועות, אישור/דחייה בשורה, "לסמן" פותח ישר את "התקיים".
- מחשב: גריד שנגלל בפנים עם כותרת ימים קבועה, נפתח ליד השיעור הראשון, היום מודגש, ספירת שיעורים ופנויים לכל יום.
- לחיצה על מועד פנוי או סגור: סגירה/פתיחה (`SlotSheet`). מועדים שנסגרו בגלל Google מוצגים.
- מיקומים בשחור־אפור: כפר יונה שחור, אורנית אפור, בית מקווקו.

## עמוד לקוחה

- `/admin/clients/:id` במקום הגיליון: פרופיל עם התקשרות/וואטסאפ/מייל, ארבעה מספרים (שיעור הבא, יתרת חבילה, התקיימו, חוב), ולשוניות: פרטים (בנייד), שיעורים, חבילות, אימון. במחשב הפרופיל בטור קבוע.
- טפסי הוספה (תזכורת, תרגיל, הערות) נפתחים רק בלחיצה. מפרטי שיעור ביומן יש קישור לעמוד הלקוחה.
