import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  as?: 'div' | 'button' | 'a'
  interactive?: boolean
}

/** משטח בסיסי: רקע surface, פינות מעוגלות נדיבות, צל רך. */
export function Card({
  className,
  interactive = false,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'bg-surface rounded-[var(--radius-card)] shadow-soft p-4',
        interactive &&
          'cursor-pointer transition-transform duration-150 ease-[var(--ease-out-soft)] hover:-translate-y-0.5 active:scale-[0.99]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
