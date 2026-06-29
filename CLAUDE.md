# CLAUDE.md — טל פילאטיס Booking App

## מה זה

PWA להזמנות ותשלומים לשיעורי פילאטיס פרטיים של טל הראל.
Vite + React + TS + Tailwind v4, Supabase backend, Grow payments. אירוח: Cloudflare Pages.

## כללי ברזל

- האפליקציה כולה **RTL ובעברית**. פונט **Heebo**.
- לעולם לא להשתמש במילה **"סטודיו"**. המיקום: "אצל טל באורנית" / "אצל טל בכפר יונה" / "אצלך בבית".
- **Mobile-first (~380px)**. חוויה ברמת אפליקציות מובילות: skeletons לטעינה, toast לכל פעולה, מעברים עדינים.
- צבעים (tokens ב-`src/index.css` תחת `@theme`): bg `#FAF6F1`, surface `#F2E9DC`, ink `#2C2014`, accent טיל `#3E7C78`. בלי לסטות מהפלטה.
- **3 שירותים בלבד**: מזרן, מכשירים, שיקומי. בלי קבוצות/זוגות.
- **מודל הזמנה מיידית:** שיעור רגיל מתוך זמינות שפורסמה נקבע **מיד** (`approved`+`booked`), בלי אישור. `pending` רק לשירות עם `services.requires_approval` (כרגע שיקומי — תיאום טלפוני). קופי: "הזמנת שיעור" (לא "בקשת שיעור").
- **כל השיעורים 50 דקות** (אינטרוול התחלה 60). מחירון: מזרן 180 / בית 220 (מוצג כמחיר אחד, בלי "תוספת נסיעה") / מכשירים 250 / שיקומי 250. כרטיסיות/חבילות = Phase B (טרם).
- כל שינוי כספי עובר דרך **Edge Function (service role)**, לא מהדפדפן. **RLS תמיד פעיל**.
- כתובת טל המדויקת נחשפת ללקוחה **רק אחרי אישור**. נשמרת ב-`settings.business_private` (admin-only RLS), נחשפת ללקוחה מאושרת רק דרך Edge Function `get-tal-address`. **אסור** להחזיר אותה ל-`settings.business` הציבורי או לקרוא ישירות מהדפדפן.
- **לפני production:** תבניות מייל של Supabase Auth חייבות עברית + RTL, ו-SMTP מותאם כדי שמיילים יישלחו מ"טל פילאטיס" ולא מ-Supabase. פירוט ב-`README.md` (סעיף "מיילים של Supabase Auth").

## מבנה

- `src/lib/` — supabase client, types (נגזר מהסכמה), format (תאריך/שעה/מחיר בעברית), cn.
- `src/components/ui/` — Button, Card, Sheet, Toast, Skeleton, Input, EmptyState, Calendar.
- `src/hooks/` — useAuth (Provider).
- `src/features/` — auth, home, (booking / client-area / admin — Phase 1+).
- `supabase/migrations/` — סכמה + RLS + seed.
- `supabase/functions/` — Edge Functions (Phase 1+).

## ייבוא

alias `@` → `src` (מוגדר ב-`vite.config.ts` + `tsconfig.app.json`). לדוגמה: `import { Button } from '@/components/ui'`.

## פקודות

- dev: `npm run dev`
- build: `npm run build`
- lint: `npm run lint`
- supabase migrations: `supabase db push`
- deploy: אוטומטי דרך Cloudflare Pages על push ל-main

## עלות

‎₪0 קבוע. רק עמלת עסקה ב-Grow. לא להכניס שום שירות בתשלום קבוע בלי לשאול.
