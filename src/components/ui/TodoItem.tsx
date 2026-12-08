import type { ReactNode } from 'react'
import { IconBell, IconCalendar, IconChat, IconCheck, IconUsers, IconClipboard, IconPayment, IconPlus, IconTicket } from '@/components/icons'

const KINDS = {
  birthday: { tone: 'bg-surface text-ink', Icon: IconBell },
  absent: { tone: 'bg-surface text-ink', Icon: IconUsers },
  charge: { tone: 'bg-orange-100 text-warn', Icon: IconPayment },
  mark: { tone: 'bg-surface text-ink', Icon: IconCheck },
  request: { tone: 'bg-surface text-ink', Icon: IconPlus },
  horizon: { tone: 'bg-surface text-ink', Icon: IconCalendar },
  card: { tone: 'bg-orange-100 text-warn', Icon: IconTicket },
  followup: { tone: 'bg-surface text-ink', Icon: IconBell },
  referral: { tone: 'bg-surface text-ink', Icon: IconUsers },
  review: { tone: 'bg-surface text-ink', Icon: IconChat },
  conflict: { tone: 'bg-orange-100 text-warn', Icon: IconCalendar },
  health: { tone: 'bg-surface text-ink', Icon: IconClipboard },
}

/** שורה ברשימת "לטיפול". */
export function TodoItem({
  kind,
  label,
  value,
  onClick,
}: {
  kind: keyof typeof KINDS
  label: string
  value?: ReactNode
  onClick: () => void
}) {
  const { tone, Icon } = KINDS[kind]
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[46px] w-full items-center gap-2.5 border-t border-line text-right text-sm"
    >
      <span className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] ${tone}`}>
        <Icon size={16} />
      </span>
      <span className="flex-1">{label}</span>
      {value && <b className="num">{value}</b>}
    </button>
  )
}
