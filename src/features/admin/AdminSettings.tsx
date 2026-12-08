import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AppShell } from '@/components/AppShell'
import { Page, PageHeader } from '@/components/Page'
import { Button, Card } from '@/components/ui'
import { ArrivalSettings } from './ArrivalSettings'
import { BusyCalendarSettings } from './BusyCalendarSettings'
import { ClinicSettings } from './ClinicSettings'
import { GrowthSettings } from './GrowthSettings'
import { ReminderSettings } from './ReminderSettings'
import { NotificationsCard } from '@/components/NotificationsCard'
import { useAuth } from '@/hooks/useAuth'

function Group({ first, children }: { first?: boolean; children: ReactNode }) {
  return (
    <h2 className={`mb-2 text-sm font-bold text-muted ${first ? '' : 'mt-8 lg:first:mt-0'}`}>{children}</h2>
  )
}

/** הגדרות, מחולקות לשני נושאים (שני טורים במחשב). */
export function AdminSettings() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  return (
    <AppShell>
      <Page width="wide">
        <PageHeader title="הגדרות" />
        <div className="grid items-start gap-x-6 lg:grid-cols-2">
          <section>
            <Group first>החשבון והשיעורים</Group>
            <Card>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-bold">{profile?.full_name}</div>
                  <div className="truncate text-sm text-muted">{profile?.email}</div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await signOut()
                    navigate('/login', { replace: true })
                  }}
                >
                  התנתקות
                </Button>
              </div>
            </Card>
            <NotificationsCard className="mt-4" />
            <ReminderSettings />
            <ArrivalSettings />
          </section>
          <section>
            <Group>יומן וקליניקות</Group>
            <BusyCalendarSettings />
            <ClinicSettings />
            <Group>שיתוף וביקורות</Group>
            <GrowthSettings />
          </section>
        </div>
      </Page>
    </AppShell>
  )
}
