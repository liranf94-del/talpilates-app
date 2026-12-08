import { cn } from '@/lib/cn'

/** לוגו טל פילאטיס: העיגול עם הדמות (שקוף מסביב). */
export function Logo({
  size = 56,
  className,
}: {
  size?: number
  className?: string
}) {
  return (
    <img
      src="/brand/tal-badge.png"
      alt="טל פילאטיס"
      width={size}
      height={size}
      className={cn('inline-block shrink-0 rounded-full', className)}
      style={{ width: size, height: size }}
    />
  )
}
