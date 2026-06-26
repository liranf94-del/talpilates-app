# טל פילאטיס — אפליקציית הזמנות ותשלומים

PWA להזמנת שיעורי פילאטיס פרטיים אצל טל הראל. עברית מלאה, RTL, mobile-first.
‎₪0 עלות קבועה — רק עמלת עסקה ב-Grow.

> סטטוס: **Phase 0 — תשתית** ✅ הושלמה. Phase 1 (זרימת הזמנה, תשלום, אישורים) בהמשך.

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

**הגדרת אדמין (טל):** אחרי שטל נרשמת, להריץ ב-SQL editor:
```sql
update public.profiles set role = 'admin' where email = '<המייל של טל>';
```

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
