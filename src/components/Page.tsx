import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

const WIDTH = {
  /** רשימה אחת: צר בטלפון, בינוני במחשב */
  normal: 'lg:max-w-3xl',
  /** שני טורים במחשב */
  wide: 'lg:max-w-6xl',
} as const

/** מעטפת עמוד ניהול: אותם שוליים ורוחב בכל העמודים. */
export function Page({
  width = 'normal',
  className,
  children,
}: {
  width?: keyof typeof WIDTH
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('mx-auto w-full max-w-md px-4 py-5 lg:px-8 lg:py-8', WIDTH[width], className)}>
      {children}
    </div>
  )
}

/** כותרת עמוד: שם, שורת הסבר קצרה ופעולה ראשית בצד. */
export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
}) {
  return (
    <header className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[22px] font-extrabold leading-tight lg:text-[26px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  )
}
