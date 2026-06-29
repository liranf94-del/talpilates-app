import { cn } from '@/lib/cn'

/**
 * לוגו טל פילאטיס — דיסקה עגולה (סילואטה שחורה על קרם), זהה לאתר.
 * ה-PNG המקורי בלי שקיפות, לכן מגדילים מעט וחותכים לעיגול כדי שהפינות
 * המקוריות לעולם לא יציצו. לשימוש חוזר: login / splash / header.
 */
export function Logo({
  size = 56,
  className,
}: {
  size?: number
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-surface shadow-soft',
        className,
      )}
      style={{ width: size, height: size }}
    >
      <img
        src="/brand/tal-pilates-logo.png"
        alt="טל פילאטיס"
        className="h-[112%] w-[112%] max-w-none object-cover"
      />
    </span>
  )
}
