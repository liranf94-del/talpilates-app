import { cn } from '@/lib/cn'

/** שבב של שעה פנויה. הראשון (הקרוב) בשחור. */
export function SlotChip({
  day,
  time,
  primary = false,
  onClick,
}: {
  day: string
  time: string
  primary?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex h-[72px] w-[100px] shrink-0 flex-col items-center justify-center rounded-[14px] border',
        primary ? 'border-black bg-black text-white' : 'border-line bg-card text-ink',
      )}
    >
      <span className="num text-base">{day}</span>
      <span className="text-[13px] tabular-nums">{time}</span>
    </button>
  )
}
