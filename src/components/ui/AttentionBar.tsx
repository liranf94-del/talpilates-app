/** פס אפור עם נקודה כתומה: כמה מחכה לטיפול. */
export function AttentionBar({
  count,
  items,
  onClick,
}: {
  count: number
  items: string[]
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[46px] w-full items-center gap-2.5 rounded-[14px] bg-surface px-3.5 py-2 text-right text-[13px]"
    >
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-warn" />
      <span className="flex-1">
        <b>{count} לטיפול:</b> {items.join(' · ')}
      </span>
      <span aria-hidden>‹</span>
    </button>
  )
}
