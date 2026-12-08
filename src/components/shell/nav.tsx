import type { ReactNode } from 'react'
import {
  IconCalendar,
  IconChat,
  IconClock,
  IconDashboard,
  IconHome,
  IconPayment,
  IconPlus,
  IconTicket,
  IconUsers,
} from '@/components/icons'

export interface NavItem {
  label: string
  path: string
  icon: ReactNode
  /** כפתור שחור קטן במרכז הסרגל */
  primary?: boolean
}

export const CLIENT_TABS: NavItem[] = [
  { label: 'בית', path: '/', icon: <IconHome /> },
  { label: 'הזמנה', path: '/book', icon: <IconPlus size={18} />, primary: true },
  { label: 'השיעורים', path: '/my', icon: <IconCalendar /> },
  { label: 'חבילות', path: '/package', icon: <IconTicket /> },
]

export const ADMIN_TABS: NavItem[] = [
  { label: 'דשבורד', path: '/admin', icon: <IconDashboard /> },
  { label: 'יומן', path: '/admin/calendar', icon: <IconCalendar /> },
  { label: 'שיתוף', path: '' /* פותח גיליון שיתוף */, icon: <IconPlus size={18} />, primary: true },
  { label: 'לקוחות', path: '/admin/clients', icon: <IconUsers /> },
  { label: 'תשלום', path: '/admin/payments', icon: <IconPayment /> },
]

export const ADMIN_RAIL: NavItem[] = [
  { label: 'דשבורד', path: '/admin', icon: <IconDashboard size={20} /> },
  { label: 'יומן', path: '/admin/calendar', icon: <IconCalendar size={20} /> },
  { label: 'לקוחות', path: '/admin/clients', icon: <IconUsers size={20} /> },
  { label: 'חבילות', path: '/admin/packages', icon: <IconTicket size={20} /> },
  { label: 'תשלום', path: '/admin/payments', icon: <IconPayment size={20} /> },
  { label: 'זמינות', path: '/admin/availability', icon: <IconClock size={20} /> },
  { label: 'הודעות', path: '/admin/announcements', icon: <IconChat size={20} /> },
]

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.path === '/' || item.path === '/admin') return pathname === item.path
  return pathname === item.path || pathname.startsWith(`${item.path}/`)
}
