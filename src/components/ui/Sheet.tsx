import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  /** 'bottom' (ברירת מחדל, מובייל) או 'center' (דיאלוג) */
  variant?: 'bottom' | 'center'
}

/** גיליון תחתון / דיאלוג. Mobile-first: ברירת מחדל מחליק מלמטה. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  variant = 'bottom',
}: SheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* backdrop */}
      <button
        className="absolute inset-0 bg-ink/40 animate-fade-in"
        onClick={onClose}
        aria-label="סגירה"
        tabIndex={-1}
      />

      {/* flex-col + overflow-hidden: הכותרת נשארת, ורק אזור התוכן גולל בפנים */}
      <div
        className={cn(
          'relative z-10 flex w-full flex-col overflow-hidden bg-bg',
          variant === 'bottom'
            ? 'mt-auto rounded-t-[1.75rem] max-h-[90svh] animate-slide-up'
            : 'm-auto max-h-[85svh] max-w-md rounded-[var(--radius-card)] animate-slide-up',
        )}
      >
        {variant === 'bottom' && (
          <div className="flex shrink-0 justify-center pt-3">
            <span className="h-1.5 w-10 rounded-full bg-line" aria-hidden />
          </div>
        )}

        {title && (
          <header className="shrink-0 px-5 pt-4 pb-2">
            <h2 className="text-lg font-bold text-ink">{title}</h2>
          </header>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
