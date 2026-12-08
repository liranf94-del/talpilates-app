import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** כרטיס שחור עם סימן המים של הדמות. */
export function HeroCard({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-[var(--radius-hero)] bg-black p-4 text-white',
        className,
      )}
    >
      <img
        src="/brand/tal-figure-white.png"
        alt=""
        className="pointer-events-none absolute -bottom-1 -end-3.5 w-[170px] opacity-10"
      />
      <div className="relative">{children}</div>
    </section>
  )
}
