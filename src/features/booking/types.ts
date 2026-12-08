import type { BookingLocation, Service } from '@/lib/types'

/** טיוטת ההזמנה שנבנית לאורך ה-wizard (לפני שליחה/תשלום). */
export interface BookingDraft {
  service?: Service
  location?: BookingLocation
  address?: string // רק ל'אצלך בבית'
  date?: string // YYYY-MM-DD
  startTime?: string // HH:MM:SS
  availabilityId?: string
  notes?: string
  /** ביקור בית: קוד כניסה, חניה. נשמר בתוך notes */
  arrival?: string
}
