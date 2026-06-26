import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  // לא מפילים את האפליקציה ב-dev אם חסרים ערכים — מציגים אזהרה ברורה.
  console.warn(
    '[supabase] חסרים VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. ' +
      'העתק את .env.example ל-.env.local ומלא ערכים.',
  )
}

export const isSupabaseConfigured = Boolean(url && anonKey)

// כש-env חסר (dev בלי .env.local) — createClient זורק "supabaseUrl is required".
// משתמשים ב-placeholder תקין כדי שהאפליקציה תיטען ותציג מצב "לא מחובר",
// בלי לקרוס. כל הקריאות יושבתו ב-UI דרך isSupabaseConfigured.
const PLACEHOLDER_URL = 'https://placeholder.supabase.co'
const PLACEHOLDER_KEY = 'public-anon-placeholder'

export const supabase = createClient(
  url || PLACEHOLDER_URL,
  anonKey || PLACEHOLDER_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true, // נחוץ ל-Magic Link / OAuth redirect
    },
  },
)
