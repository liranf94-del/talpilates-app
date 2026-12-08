# CLAUDE.md — טל פילאטיס Booking App

## מה זה

PWA להזמנות ותשלומים לשיעורי פילאטיס פרטיים של טל הראל.
Vite + React + TS + Tailwind v4, Supabase backend, Grow payments. אירוח: Cloudflare Pages.

## כללי ברזל

- האפליקציה כולה **RTL ובעברית**.
- פונט (v3): מחסנית מערכת `-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, 'Segoe UI', 'Heebo', sans-serif`. Heebo הוא גיבוי בלבד.
- לעולם לא להשתמש במילה **"סטודיו"**. המיקום: "אצל טל באורנית" / "אצל טל בכפר יונה" / "אצלך בבית".
- **Mobile-first (~380px)**. חוויה ברמת אפליקציות מובילות: skeletons לטעינה, toast לכל פעולה, מעברים עדינים.
- צבעים (v3, tokens ב-`src/index.css` תחת `@theme`, פירוט בסעיף 2 של `docs/SPEC-app-v3.md`): page `#F6F5F2`, card `#FFFFFF`, line `#E5E5E5`, ink `#111111`, muted `#6B6B6B`, black `#0B0B0B` (פעולה ראשית), accent טיל `#3E7C78` (על שחור `#7FD1C7`), cream `#FAF6F1` (כרטיסייה בלבד), warn `#C2410C`, travel `#B45309`, danger `#BE123C`/`#FDE7EC`. בלי לסטות מהפלטה.
- רדיוסים: כרטיס 16, כרטיס מרכזי 22, כפתור 10. מספרים ושעות: class `num`. אייקונים: SVG בקו מ-`src/components/icons.tsx`, בלי אימוג'י.
- **אין מסך בלי ניווט:** כל מסך פנימי עטוף ב-`AppShell`.
- **3 שירותים בלבד**: מזרן, מכשירים, שיקומי. בלי קבוצות/זוגות.
- **מודל הזמנה מיידית:** שיעור רגיל מתוך זמינות שפורסמה נקבע **מיד** (`approved`+`booked`), בלי אישור. `pending` רק לשירות עם `services.requires_approval` (כרגע שיקומי — תיאום טלפוני). קופי: "הזמנת שיעור" (לא "בקשת שיעור").
- **כל השיעורים 50 דקות** (אינטרוול התחלה 60). מחירון: מזרן 180 / בית 220 (מוצג כמחיר אחד, בלי "תוספת נסיעה") / מכשירים 250 / שיקומי 250. כרטיסיות/חבילות = Phase B (טרם).
- כל שינוי כספי עובר דרך **Edge Function (service role)**, לא מהדפדפן. **RLS תמיד פעיל**.
- כתובת טל המדויקת נחשפת ללקוחה **רק אחרי אישור**. נשמרת ב-`settings.business_private` (admin-only RLS), נחשפת ללקוחה מאושרת רק דרך Edge Function `get-tal-address`. **אסור** להחזיר אותה ל-`settings.business` הציבורי או לקרוא ישירות מהדפדפן.
- **לפני production:** תבניות מייל של Supabase Auth חייבות עברית + RTL, ו-SMTP מותאם כדי שמיילים יישלחו מ"טל פילאטיס" ולא מ-Supabase. פירוט ב-`README.md` (סעיף "מיילים של Supabase Auth").

## מבנה

- `src/lib/` — supabase client, types (נגזר מהסכמה), format (תאריך/שעה/מחיר בעברית), time (תאריכים לפי שעון ישראל), cn (בלי tailwind-merge: לא לדרוס צבע/ריווח של רכיב דרך className), authNext (יעד אחרי כניסה).
- `src/components/ui/` — Button, Card, Sheet, Toast, Skeleton, Input, EmptyState, Calendar, StatCard, HeroCard, LessonPass, PunchCard, ListRow, TravelRow, AttentionBar, SlotChip, TodoItem.
- `src/components/shell/` — Header, GlassTabBar, SideRail, nav (פריטי הניווט). המעטפת: `src/components/AppShell.tsx`.
- `docs/` — אפיון v3 והדמיות (`docs/design/`).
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
