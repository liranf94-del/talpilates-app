import type { ReactNode } from 'react'
import { IconBell, IconCalendar, IconChat, IconCheck, IconUsers, IconClipboard, IconPayment, IconPlus, IconTicket } from '@/components/icons'

const KINDS = {
  birthday: { tone: 'bg-pink-100 text-pink-700', Icon: IconBell },
  absent: { tone: 'bg-accent-soft text-accent', Icon: IconUsers },
  charge: { tone: 'bg-orange-100 text-warn', Icon: IconPayment },
  mark: { tone: 'bg-accent-soft text-accent', Icon: IconCheck },
  request: { tone: 'bg-violet-100 text-violet-700', Icon: IconPlus },
  horizon: { tone: 'bg-orange-100 text-travel', Icon: IconCalendar },
  card: { tone: 'bg-orange-100 text-warn', Icon: IconTicket },
  followup: { tone: 'bg-violet-100 text-violet-700', Icon: IconBell },
  referral: { tone: 'bg-accent-soft text-accent', Icon: IconUsers },
  review: { tone: 'bg-orange-100 text-warn', Icon: IconChat },
  conflict: { tone: 'bg-orange-100 text-warn', Icon: IconCalendar },
  health: { tone: 'bg-pink-100 text-pink-700', Icon: IconClipboard },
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
