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

      <div
        className={cn(
          'relative z-10 bg-bg w-full',
          variant === 'bottom'
            ? 'mt-auto rounded-t-[1.75rem] max-h-[90svh] animate-slide-up'
            : 'm-auto max-w-md rounded-[var(--radius-card)] animate-slide-up',
        )}
      >
        {variant === 'bottom' && (
          <div className="flex justify-center pt-3">
            <span className="h-1.5 w-10 rounded-full bg-line" aria-hidden />
          </div>
        )}

        {title && (
          <header className="px-5 pt-4 pb-2">
            <h2 className="text-lg font-bold text-ink">{title}</h2>
          </header>
        )}

        <div className="px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2 overflow-y-auto">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
