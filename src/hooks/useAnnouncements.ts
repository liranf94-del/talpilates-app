import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Announcement } from '@/lib/types'

// ---------------------------------------------------------------------------
// מצב "נקרא" — localStorage בלבד (בלי טבלה): נקודה על ההמבורגר עד שנכנסים
// למסך ההודעות. נכשל בשקט אם localStorage חסום (Safari private וכו').
// ---------------------------------------------------------------------------
const SEEN_KEY = 'tal_seen_announcements'

function getSeenIds(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

function saveSeenIds(ids: string[]) {
  try {
    // שומרים רק את האחרונים כדי שהמפתח לא יתנפח לאורך זמן
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-50)))
  } catch {
    /* חסום — פשוט תמיד תוצג נקודה; לא קריטי */
  }
}

/**
 * ההודעות הפעילות (ללקוחה). ה-RLS כבר מסנן: active + היום בתוך החלון —
 * כך הודעה נעלמת מעצמה אחרי ends_on, בלי cron.
 */
export function useActiveAnnouncements(enabled = true) {
  const [announcements, setAnnouncements] = useState<Announcement[] | null>(null)
  const [seen, setSeen] = useState<string[]>(() => getSeenIds())

  useEffect(() => {
    if (!enabled) return
    let active = true
    supabase
      .from('announcements')
      .select('*')
      .order('starts_on', { ascending: false })
      .then(({ data }) => {
        if (active) setAnnouncements((data as Announcement[]) ?? [])
      })
    return () => {
      active = false
    }
  }, [enabled])

  const unseenCount = (announcements ?? []).filter(
    (a) => !seen.includes(a.id),
  ).length

  /** מסמן את כל ההודעות הנוכחיות כנקראו (בכניסה למסך ההודעות). */
  const markAllSeen = useCallback(() => {
    if (!announcements || announcements.length === 0) return
    const merged = Array.from(
      new Set([...getSeenIds(), ...announcements.map((a) => a.id)]),
    )
    saveSeenIds(merged)
    setSeen(merged)
  }, [announcements])

  return {
    announcements,
    loading: announcements === null,
    unseenCount,
    markAllSeen,
  }
}

/** ניהול הודעות (אדמין): כולן, כולל ארכיון ועתידיות. כתיבה ישירה תחת RLS. */
export function useAdminAnnouncements() {
  const [announcements, setAnnouncements] = useState<Announcement[] | null>(null)

  const reload = useCallback(async () => {
    const { data } = await supabase
      .from('announcements')
      .select('*')
      .order('starts_on', { ascending: false })
      .order('created_at', { ascending: false })
    setAnnouncements((data as Announcement[]) ?? [])
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const create = useCallback(
    async (payload: {
      title: string
      body: string
      starts_on: string
      ends_on: string
      created_by: string | null
    }) => {
      const { error } = await supabase.from('announcements').insert(payload)
      if (!error) await reload()
      return { error }
    },
    [reload],
  )

  const update = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<Announcement, 'title' | 'body' | 'starts_on' | 'ends_on' | 'active'>
      >,
    ) => {
      const { error } = await supabase
        .from('announcements')
        .update(patch)
        .eq('id', id)
      if (!error) await reload()
      return { error }
    },
    [reload],
  )

  return { announcements, loading: announcements === null, create, update, reload }
}
