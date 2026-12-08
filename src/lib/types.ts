// ============================================================================
// טיפוסים נגזרים מסכמת Supabase (ראה supabase/migrations).
// מקור אמת יחיד לצורות הנתונים בצד הלקוח.
// ============================================================================

export type ServiceSlug = 'mat' | 'equipment' | 'rehab'

// location_mode של שירות — מצב "גולמי" לפני בחירת הלקוחה
export type LocationMode =
  | 'tal_kfar_yona' // אצל טל בכפר יונה (מכשירים)
  | 'tal_oranit_or_home' // אצל טל באורנית / אצלך בבית (מזרן)
  | 'consult' // ייעוץ ראשוני (שיקומי)

// location_mode של הזמנה — המיקום הסופי שנבחר בזרימת ההזמנה
export type BookingLocation =
  | 'tal_kfar_yona' // אצל טל בכפר יונה (מכשירים)
  | 'tal_oranit' // אצל טל באורנית (מזרן)
  | 'client_home' // אצלך בבית (מזרן)
  | 'consult' // ייעוץ ראשוני (שיקומי)

export type BookingStatus =
  | 'pending'
  | 'approved'
  | 'declined'
  | 'expired'
  | 'completed'
  | 'no_show'
  | 'cancelled'

export type AvailabilityStatus = 'open' | 'held' | 'booked' | 'blocked'

export type RecurringStatus = 'active' | 'paused' | 'cancelled'

export interface HealthDeclaration {
  pregnant?: boolean
  injuries?: string
  conditions?: string
  approvedTerms: boolean
}

export interface Profile {
  id: string
  full_name: string
  phone: string
  email: string | null
  health_declaration: HealthDeclaration | null
  health_declared_at: string | null
  internal_notes: string | null
  birth_date?: string | null
  notify_prefs?: { push?: boolean; email?: boolean } | null
  role?: 'client' | 'admin'
  created_at: string
}

export interface Service {
  id: string
  slug: ServiceSlug
  name: string
  duration_min: number
  base_price: number | null
  location_mode: LocationMode
  requires_approval?: boolean // שירות מיוחד (pending) במקום הזמנה מיידית — למשל שיקומי
  active: boolean
  sort_order: number
}

/** כל השיעורים 50 דקות (אינטרוול התחלה 60 — באפר 10 דק'). שימוש בקופי. */
export const LESSON_MINUTES = 50

export interface Availability {
  id: string
  date: string // YYYY-MM-DD
  start_time: string // HH:MM:SS
  end_time: string
  allowed_services: ServiceSlug[] | null
  status: AvailabilityStatus
  hold_expires_at: string | null
  created_at: string
}

export interface Booking {
  id: string
  client_id: string
  service_id: string
  availability_id: string | null
  date: string
  start_time: string
  location_mode: BookingLocation
  client_address: string | null
  notes: string | null
  status: BookingStatus
  amount: number
  recurring_id: string | null
  approved_at: string | null
  decide_deadline: string | null
  google_event_id: string | null
  created_at: string
}

// הערה: public.payments (0001) היא טבלת Grow ישנה שלא בשימוש — הפנקס הידני
// הוא public.payment_records (0017). ראו PaymentRecord בהמשך.

export interface RecurringBooking {
  id: string
  client_id: string
  service_id: string
  weekday: number // 0..6
  start_time: string
  location_mode: BookingLocation
  client_address: string | null
  status: RecurringStatus
  approved_at: string | null
  next_date: string | null
  created_at: string
}

export type PlanType = 'single' | 'package' | 'monthly' | 'contact'

export interface Plan {
  id: string
  slug: string
  service_slug: ServiceSlug | null
  title: string
  plan_type: PlanType
  lessons_count: number | null
  price_ils: number | null
  price_per_lesson: number | null
  validity_days: number | null
  location_mode: string | null
  active: boolean
  sort_order: number
  metadata: Record<string, unknown> | null
  created_at: string
}

export type PunchCardStatus = 'active' | 'used_up' | 'expired' | 'cancelled'

export interface PunchCard {
  id: string
  client_id: string
  plan_id: string | null
  service_slug: ServiceSlug | null
  location_mode: string | null
  total: number // total_lessons
  remaining: number // remaining_lessons (used = total - remaining)
  purchased_at: string | null
  expires_at: string | null
  status: PunchCardStatus
  admin_note: string | null
  created_by: string | null
  created_at: string
}

export interface PunchCardFreeze {
  id: string
  card_id: string
  from_date: string
  to_date: string
  reason: string | null
}

export type UsageType = 'completed' | 'no_show' | 'late_cancel' | 'manual'

export interface PunchCardUsage {
  id: string
  punch_card_id: string
  booking_id: string
  usage_type: UsageType
  used_at: string
  restored_at: string | null
  created_at: string
}

export interface Setting<T = unknown> {
  key: string
  value: T
}

// ----------------------------------------------------------------------------
// קבועים שיתופיים לתצוגה
// ----------------------------------------------------------------------------

export const SERVICE_LABELS: Record<ServiceSlug, string> = {
  mat: 'פילאטיס מזרן',
  equipment: 'פילאטיס מכשירים',
  rehab: 'פילאטיס שיקומי',
}

/** מטא לתצוגה: אייקון + שורת הסבר קצרה לכל שירות (בלי המילה "סטודיו"). */
export const SERVICE_META: Record<ServiceSlug, { icon: string; tagline: string }> = {
  mat: { icon: '🧘‍♀️', tagline: 'אצל טל באורנית או אצלך בבית · 50 דקות' },
  equipment: { icon: '🤸‍♀️', tagline: 'אצל טל בכפר יונה · 50 דקות' },
  rehab: { icon: '🩹', tagline: 'בכפר יונה · בתיאום טלפוני עם טל' },
}

/** אפשרויות המיקום לשיעור מזרן — השאלה היחידה בזרימה (סעיף 6.1). */
export const MAT_LOCATION_OPTIONS: Array<{
  value: Extract<BookingLocation, 'tal_oranit' | 'client_home'>
  label: string
  icon: string
}> = [
  { value: 'tal_oranit', label: 'אצל טל באורנית', icon: '🏡' },
  { value: 'client_home', label: 'אצלך בבית', icon: '📍' },
]

export const LOCATION_LABELS: Record<string, string> = {
  tal_kfar_yona: 'אצל טל בכפר יונה',
  tal_oranit: 'אצל טל באורנית',
  client_home: 'אצלך בבית',
  consult: 'ייעוץ ראשוני',
}

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'ממתין לאישור',
  approved: 'מאושר',
  declined: 'נדחה',
  expired: 'פג תוקף',
  completed: 'התקיים',
  no_show: 'לא הגיע/ה',
  cancelled: 'בוטל',
}

/** הודעה מטעם טל (announcements) — נראית ללקוחות רק בחלון התאריכים. */
export interface Announcement {
  id: string
  title: string
  body: string
  starts_on: string // YYYY-MM-DD
  ends_on: string // YYYY-MM-DD
  active: boolean
  created_by: string | null
  created_at: string
}

/** מטא-דאטה רשות של מסלול (plans.metadata) — טקסטים שיווקיים לקטלוג. */
export interface PlanMetadata {
  description?: string
  suitable_for?: string
  notes?: string
}

export type PlanRequestStatus = 'pending' | 'approved' | 'declined' | 'cancelled'

/** בקשת רכישת חבילה / הצטרפות למנוי — מאושרת ידנית ע"י טל אחרי תשלום. */
export interface PlanRequest {
  id: string
  client_id: string
  plan_id: string
  status: PlanRequestStatus
  note: string | null
  decline_reason: string | null
  punch_card_id: string | null
  decided_by: string | null
  decided_at: string | null
  created_at: string
}

// ---------------------------------------------------------------------------
// תשלומים ידניים (public.payment_records) — פנקס רישום בלבד, בלי ספק סליקה.
// (public.payments הישנה של Grow לא בשימוש.)
// ---------------------------------------------------------------------------
export type PaymentKind =
  | 'lesson'
  | 'no_show'
  | 'late_cancel'
  | 'package'
  | 'membership'
  | 'other'
export type PaymentStatus = 'pending' | 'paid' | 'waived'
export type PaymentMethod = 'bit' | 'cash' | 'bank_transfer' | 'other'

export interface PaymentRecord {
  id: string
  client_id: string
  amount_ils: number
  kind: PaymentKind
  status: PaymentStatus
  method: PaymentMethod | null
  paid_at: string | null
  note: string | null
  booking_id: string | null
  plan_request_id: string | null
  punch_card_id: string | null
  created_by: string | null
  created_at: string
}

export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  lesson: 'שיעור',
  no_show: 'אי-הגעה',
  late_cancel: 'ביטול מאוחר',
  package: 'חבילה',
  membership: 'מנוי',
  other: 'אחר',
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  bit: 'ביט',
  cash: 'מזומן',
  bank_transfer: 'העברה בנקאית',
  other: 'אחר',
}
