import { useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, Card } from '@/components/ui'
import { ArrivalSettings } from './ArrivalSettings'
import { BusyCalendarSettings } from './BusyCalendarSettings'
import { ClinicSettings } from './ClinicSettings'
import { GrowthSettings } from './GrowthSettings'
import { ReminderSettings } from './ReminderSettings'
import { NotificationsCard } from '@/components/NotificationsCard'
import { useAuth } from '@/hooks/useAuth'

/** הגדרות: כרגע החשבון וההתנתקות (במחשב אין המבורגר). */
export function AdminSettings() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-md px-5 py-6">
        <h1 className="text-2xl font-extrabold text-ink">הגדרות</h1>
        <Card className="mt-6" title="החשבון">
          <p className="text-sm text-muted">{profile?.full_name}</p>
          <p className="text-sm text-muted">{profile?.email}</p>
          <Button
            variant="secondary"
            fullWidth
            className="mt-4"
            onClick={async () => {
              await signOut()
              navigate('/login', { replace: true })
            }}
          >
            התנתקות
          </Button>
        </Card>
        <NotificationsCard className="mt-4" />
        <ReminderSettings />
        <ArrivalSettings />
        <BusyCalendarSettings />
        <ClinicSettings />
        <GrowthSettings />
      </div>
    </AppShell>
  )
}
