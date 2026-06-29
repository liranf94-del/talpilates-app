import { Button } from '@/components/ui'
import type { ServiceSlug } from '@/lib/types'

interface BitPrepayProps {
  serviceSlug: ServiceSlug
  amount: number
  /** אובייקט payment_links מ-settings. */
  links: Record<string, string | null> | null
}

/**
 * תשלום מראש בביט — אופציונלי ומנותק לחלוטין ממצב ההזמנה.
 * פתרון ביניים עד שנבחר ספק סליקה אמיתי. מיועד להסרה/החלפה קלה:
 * רכיב עצמאי, בלי state תשלום, בלי כתיבה ל-DB. רק פותח קישור חיצוני.
 *
 * קישור: service-specific (<slug>_<amount>_bit_url) → נפילה ל-bit_url גנרי.
 */
export function BitPrepay({ serviceSlug, amount, links }: BitPrepayProps) {
  const url =
    links?.[`${serviceSlug}_${Math.round(amount)}_bit_url`] ??
    links?.['bit_url'] ??
    null

  return (
    <div className="mt-8 rounded-[var(--radius-card)] border border-line bg-surface p-5 text-right">
      <h3 className="text-base font-bold text-ink">רוצה לשלם מראש?</h3>
      <p className="mt-1 text-sm text-muted">
        אפשר לשלם בביט לפני השיעור. אין חובה לשלם עכשיו.
      </p>

      {url ? (
        <>
          <Button
            fullWidth
            size="lg"
            className="mt-4"
            onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
          >
            <span aria-hidden>📲</span> תשלום בביט
          </Button>
          <p className="mt-3 text-xs text-muted">
            התשלום מתבצע מחוץ לאפליקציה. טל תאשר את קבלת התשלום ידנית.
          </p>
        </>
      ) : (
        <p className="mt-4 rounded-2xl bg-bg px-4 py-3 text-center text-sm text-muted">
          אפשרות תשלום בביט תתווסף בקרוב.
        </p>
      )}
    </div>
  )
}
