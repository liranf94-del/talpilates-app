import { forwardRef } from 'react'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'onAccent'
type Size = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  fullWidth?: boolean
}

const variants: Record<Variant, string> = {
  primary: 'bg-black text-white hover:brightness-150 active:brightness-125',
  secondary: 'bg-card text-ink border border-line hover:bg-page active:bg-surface',
  ghost: 'bg-transparent text-ink hover:bg-surface active:bg-surface',
  danger: 'bg-danger-soft text-danger hover:brightness-95 active:brightness-90',
  // כפתור לבן בולט לשימוש מעל משטח accent (טיל) — ניגודיות גבוהה, נראה פעיל ומזמין.
  onAccent: 'bg-white text-accent shadow-soft hover:brightness-95 active:brightness-90',
}

const sizes: Record<Size, string> = {
  sm: 'h-10 px-4 text-sm rounded-[var(--radius-btn)]',
  md: 'h-12 px-5 text-[15px] rounded-[var(--radius-btn)]',
  lg: 'h-14 px-6 text-base rounded-[var(--radius-btn)]',
}

/** כפתור ראשי עם מצב טעינה ויעד מגע ≥44px. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    fullWidth = false,
    className,
    disabled,
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'relative inline-flex items-center justify-center gap-2 font-semibold',
        'transition-[filter,background-color,transform] duration-150 ease-[var(--ease-out-soft)]',
        'disabled:opacity-50 disabled:cursor-not-allowed select-none',
        'active:scale-[0.98]',
        variants[variant],
        sizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading && (
        <span
          className="absolute inline-block h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden
        />
      )}
      <span className={cn('inline-flex items-center gap-2', loading && 'opacity-0')}>
        {children}
      </span>
    </button>
  )
})
