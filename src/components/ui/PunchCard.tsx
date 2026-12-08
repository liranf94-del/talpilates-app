/** הכרטיסייה: נייר קרם מוטה, משבצות שנוצלו מנוקבות. */
export function PunchCard({
  title,
  validUntil,
  total,
  remaining,
  note,
  onBook,
}: {
  title: string
  validUntil?: string
  total: number
  remaining: number
  /** למשל "מוקפאת עד 1.2" */
  note?: string
  onBook?: () => void
}) {
  const used = Math.max(0, total - remaining)
  const notch = 'absolute top-1/2 -mt-2.5 h-5 w-5 rounded-full bg-hole'
  return (
    <section
      aria-label={title}
      className="relative -rotate-1 rounded-[18px] border border-cream-line bg-cream p-4 shadow-[0_8px_20px_rgba(0,0,0,0.06)]"
    >
      <i aria-hidden className={`${notch} -start-[11px] border-e border-cream-line`} />
      <i aria-hidden className={`${notch} -end-[11px] border-s border-cream-line`} />

      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/brand/tal-badge.png" alt="" className="h-[34px] w-[34px] rounded-full" />
          <div className="min-w-0">
            <div className="text-[15px] font-extrabold">{title}</div>
            {validUntil && <div className="text-xs text-muted">בתוקף עד {validUntil}</div>}
          </div>
        </div>
        <div className="shrink-0 text-center">
          <div className="num text-[26px] leading-none">{remaining}</div>
          <div className="text-[11px] text-muted">נשארו</div>
        </div>
      </div>

      {note && (
        <div className="mt-2.5 rounded-[var(--radius-btn)] bg-card px-3 py-1.5 text-center text-xs font-semibold text-accent">
          {note}
        </div>
      )}

      <div
        role="img"
        aria-label={`${used} מתוך ${total} מפגשים נוצלו, נשארו ${remaining}`}
        className="mx-1.5 mt-3.5 grid grid-cols-5 justify-items-center gap-y-2.5"
      >
        {Array.from({ length: total }, (_, i) =>
          i < used ? (
            <i key={i} className="h-9 w-9 rounded-full bg-hole shadow-[inset_0_2px_5px_rgba(0,0,0,0.22)]" />
          ) : (
            <span key={i} className="grid h-9 w-9 place-items-center rounded-full border-[1.5px] border-ink bg-card">
              <img src="/brand/tal-figure-black.png" alt="" className="w-6" />
            </span>
          ),
        )}
      </div>

      {onBook && (
        <button
          type="button"
          onClick={onBook}
          className="mt-3.5 h-[42px] w-full rounded-[var(--radius-btn)] bg-black text-sm font-bold text-white"
        >
          קביעת שיעור מהכרטיסייה
        </button>
      )}
    </section>
  )
}
