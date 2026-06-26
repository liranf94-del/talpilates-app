import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

/** מצב טעינה — skeleton, לא ספינר ריק (עקרון UI מסעיף 7). */
export function Skeleton({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('skeleton rounded-xl', className)}
      aria-hidden
      {...props}
    />
  )
}

/** שלד של כרטיס שיעור — לשימוש חוזר ברשימות בזמן טעינה. */
export function BookingCardSkeleton() {
  return (
    <div className="bg-surface rounded-[var(--radius-card)] p-4 shadow-soft">
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-24" />
        </div>
        <Skeleton className="h-9 w-20 rounded-xl" />
      </div>
    </div>
  )
}
