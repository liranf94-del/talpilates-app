/** כרטיס השיעור של המתאמנת. תצוגה בלבד; הנתונים והפעולות מגיעים מבחוץ. */
export function LessonPass({
  time,
  day,
  service,
  session,
  place,
  instructor = 'טל הראל',
  freeCancelUntil,
  onReschedule,
  onCancel,
}: {
  time: string
  day: string
  service: string
  /** למשל "מפגש 8 מתוך 10" */
  session?: string
  place: string
  instructor?: string
  freeCancelUntil: string
  onReschedule?: () => void
  onCancel?: () => void
}) {
  const columns = [
    { label: 'מקום', value: place },
    { label: 'מדריכה', value: instructor },
    { label: 'ביטול בחינם עד', value: freeCancelUntil, accent: true },
  ]
  return (
    <section
      aria-label="השיעור הקרוב"
      className="relative overflow-hidden rounded-[var(--radius-hero)] bg-black text-white shadow-pop"
    >
      <img
        src="/brand/tal-figure-white.png"
        alt=""
        className="pointer-events-none absolute -end-4 top-8 w-[180px] opacity-8"
      />
      <div className="relative px-[18px] pb-3.5 pt-4">
        <div className="flex justify-between gap-2 text-[11px] tracking-wide text-white/65">
          <span>כרטיס לשיעור הקרוב</span>
          {session && <span className="tabular-nums">{session}</span>}
        </div>
        <div className="mt-2 flex items-end justify-between gap-3">
          <div className="num text-[64px] leading-[0.9] tracking-tight">{time}</div>
          <div className="min-w-0 pb-1 text-left">
            <div className="num text-[22px]">{day}</div>
            <div className="text-[13px] text-white/70">{service}</div>
          </div>
        </div>
      </div>

      {/* קו ניקוב עם שקעים בצבע הרקע */}
      <div aria-hidden className="relative mx-[18px] border-t-2 border-dashed border-white/20">
        <i className="absolute -start-[29px] -top-3 h-[22px] w-[22px] rounded-full bg-hole" />
        <i className="absolute -end-[29px] -top-3 h-[22px] w-[22px] rounded-full bg-hole" />
      </div>

      <div className="relative px-[18px] pb-4 pt-3.5">
        <dl className="grid grid-cols-3 gap-2">
          {columns.map((c) => (
            <div key={c.label}>
              <dt className="text-[10px] text-white/65">{c.label}</dt>
              <dd className={`mt-0.5 text-sm font-bold tabular-nums ${c.accent ? 'text-accent-on-dark' : ''}`}>
                {c.value}
              </dd>
            </div>
          ))}
        </dl>
        {(onReschedule || onCancel) && (
          <div className="mt-3 flex gap-2">
            {onReschedule && (
              <button
                type="button"
                onClick={onReschedule}
                className="h-[42px] flex-1 rounded-[var(--radius-btn)] bg-white text-sm font-bold text-black"
              >
                החלפת מועד
              </button>
            )}
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="h-[42px] flex-1 rounded-[var(--radius-btn)] border border-rose-300/50 text-sm font-semibold text-rose-300"
              >
                ביטול
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
