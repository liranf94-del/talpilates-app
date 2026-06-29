// ============================================================================
// טל פילאטיס — עזר ניכוי כרטיסייה (Phase B), משותף ל-Edge Functions
// ----------------------------------------------------------------------------
// רושם ניצול שיעור (completed / no_show / late_cancel) ומנכה שיעור אחד מכרטיסייה
// פעילה ותקפה שמתאימה לשירות+מיקום. idempotent דרך UNIQUE(booking_id) בטבלת
// punch_card_usages — אותו booking לא ינוכה פעמיים. אם אין כרטיסייה מתאימה —
// לא מנכים ולא נכשלים (השיעור ייחשב כשיעור בודד).
// ============================================================================
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

export interface UsageInput {
  bookingId: string
  clientId: string
  serviceSlug: string
  locationMode: string
  usageType: 'completed' | 'no_show' | 'late_cancel'
}

export interface UsageResult {
  deducted: boolean
  punch_card_id?: string
}

function israelToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
  }).format(new Date())
}

export async function recordLessonUsage(
  admin: SupabaseClient,
  input: UsageInput,
): Promise<UsageResult> {
  // כבר נוכה? (idempotent — בלי לנכות שוב)
  const { data: existing } = await admin
    .from('punch_card_usages')
    .select('id')
    .eq('booking_id', input.bookingId)
    .maybeSingle()
  if (existing) return { deducted: true }

  const today = israelToday()
  const { data: cards } = await admin
    .from('punch_cards')
    .select('id, service_slug, location_mode, remaining, expires_at')
    .eq('client_id', input.clientId)
    .eq('status', 'active')
    .gt('remaining', 0)
    .order('expires_at', { ascending: true, nullsFirst: false })

  // התאמה לפי שירות + מיקום (null = מתאים לכל); תוקף לא פג
  const match = (cards ?? []).find(
    (c) =>
      (c.service_slug == null || c.service_slug === input.serviceSlug) &&
      (c.location_mode == null || c.location_mode === input.locationMode) &&
      (c.expires_at == null || c.expires_at >= today),
  )
  if (!match) return { deducted: false }

  // הכנסת ניצול — UNIQUE(booking_id) מונע ניכוי כפול גם במרוץ
  const { error: insErr } = await admin.from('punch_card_usages').insert({
    punch_card_id: match.id,
    booking_id: input.bookingId,
    usage_type: input.usageType,
  })
  if (insErr) return { deducted: true } // כפילות — כבר נספר

  const newRemaining = Number(match.remaining) - 1
  await admin
    .from('punch_cards')
    .update({
      remaining: newRemaining,
      status: newRemaining <= 0 ? 'used_up' : 'active',
    })
    .eq('id', match.id)
    .gt('remaining', 0)

  return { deducted: true, punch_card_id: match.id }
}
