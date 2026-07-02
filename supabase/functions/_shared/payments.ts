// ============================================================================
// טל פילאטיס — פנקס תשלומים משותף (service role)
// ----------------------------------------------------------------------------
// יצירת שורת תשלום כתופעת-לוואי של פעולה קיימת (הושלם/אי-הגעה/ביטול מאוחר/
// אישור חבילה). כללי ברזל:
//   • לעולם לא זורק — כישלון ברישום תשלום נרשם ללוג והפעולה הראשית ממשיכה.
//   • idempotent — unique על booking_id/plan_request_id; כפילות נבלעת בשקט.
//   • שיעור שנוכה מחבילה (ניצול חי) לא מייצר תשלום — החבילה היא התשלום.
// ============================================================================

// טיפוס מינימלי של supabase client (בלי תלות בטיפוסים של הספרייה)
// deno-lint-ignore no-explicit-any
type AdminClient = any

export type PaymentStatus = 'pending' | 'paid'
export type PaymentMethod = 'bit' | 'cash' | 'bank_transfer' | 'other'

/** true אם יש ניצול חבילה חי (לא הוחזר) על ההזמנה — המקור האמין היחיד. */
export async function hasLiveUsage(
  admin: AdminClient,
  bookingId: string,
): Promise<boolean> {
  try {
    const { data } = await admin
      .from('punch_card_usages')
      .select('id')
      .eq('booking_id', bookingId)
      .is('restored_at', null)
      .limit(1)
    return Array.isArray(data) && data.length > 0
  } catch (e) {
    // ספק = לא יוצרים חיוב (עדיף חוב חסר שטל תוסיף ידנית מחיוב שגוי)
    console.error('payments: hasLiveUsage failed', e)
    return true
  }
}

export interface BookingPaymentInput {
  bookingId: string
  clientId: string
  amount: number
  kind: 'lesson' | 'no_show' | 'late_cancel'
  status: PaymentStatus
  method?: PaymentMethod | null
  createdBy?: string | null
}

/**
 * רושם תשלום עבור שיעור, רק אם לא נוכה מחבילה ואין כבר שורה להזמנה.
 * לא זורק לעולם. סכום 0 לא נרשם (אין מה לגבות).
 */
export async function ensureBookingPayment(
  admin: AdminClient,
  input: BookingPaymentInput,
): Promise<void> {
  try {
    if (!input.amount || input.amount <= 0) return
    if (await hasLiveUsage(admin, input.bookingId)) return
    const { error } = await admin.from('payment_records').insert({
      client_id: input.clientId,
      amount_ils: input.amount,
      kind: input.kind,
      status: input.status,
      method: input.status === 'paid' ? (input.method ?? 'bit') : null,
      paid_at: input.status === 'paid' ? new Date().toISOString() : null,
      booking_id: input.bookingId,
      created_by: input.createdBy ?? null,
    })
    // 23505 (unique) = כבר נרשם — idempotent, לא שגיאה
    if (error && error.code !== '23505') {
      console.error('payments: ensureBookingPayment insert failed', error)
    }
  } catch (e) {
    console.error('payments: ensureBookingPayment failed', e)
  }
}

export interface PlanRequestPaymentInput {
  planRequestId: string
  clientId: string
  amount: number | null
  kind: 'package' | 'membership'
  status: PaymentStatus
  method?: PaymentMethod | null
  punchCardId?: string | null
  createdBy?: string | null
}

/** רושם תשלום על אישור חבילה/מנוי. מסלול "בתיאום" (מחיר null) — לא נרשם. */
export async function ensurePlanRequestPayment(
  admin: AdminClient,
  input: PlanRequestPaymentInput,
): Promise<void> {
  try {
    if (input.amount == null || input.amount <= 0) return
    const { error } = await admin.from('payment_records').insert({
      client_id: input.clientId,
      amount_ils: input.amount,
      kind: input.kind,
      status: input.status,
      method: input.status === 'paid' ? (input.method ?? 'bit') : null,
      paid_at: input.status === 'paid' ? new Date().toISOString() : null,
      plan_request_id: input.planRequestId,
      punch_card_id: input.punchCardId ?? null,
      created_by: input.createdBy ?? null,
    })
    if (error && error.code !== '23505') {
      console.error('payments: ensurePlanRequestPayment insert failed', error)
    }
  } catch (e) {
    console.error('payments: ensurePlanRequestPayment failed', e)
  }
}
