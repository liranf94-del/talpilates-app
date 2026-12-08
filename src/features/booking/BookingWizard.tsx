import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { Button, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useServices } from '@/hooks/useServices'
import { useAvailability } from '@/hooks/useAvailability'
import { useSetting } from '@/hooks/useSetting'
import type { Availability, BookingLocation, Service } from '@/lib/types'
import type { BookingDraft } from './types'
import { ServiceStep } from './steps/ServiceStep'
import { LocationStep } from './steps/LocationStep'
import { DateTimeStep } from './steps/DateTimeStep'
import { HealthStep } from './steps/HealthStep'
import { IntakeStep } from './steps/IntakeStep'
import { healthCurrent } from '@/lib/time'
import { SummaryStep } from './steps/SummaryStep'
import { BitPrepay } from './BitPrepay'
import { WaitlistButton } from '@/features/client/Waitlist'

type StepId = 'service' | 'location' | 'datetime' | 'health' | 'intake' | 'summary'

interface PricingSetting {
  home_surcharge: number
  service_areas: string[]
}

export function BookingWizard() {
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAuth()
  const { services, loading: servicesLoading, error: servicesError } =
    useServices()
  const pricing = useSetting<PricingSetting>('pricing')
  const paymentLinks = useSetting<Record<string, string | null>>('payment_links')
  const [params] = useSearchParams()

  const [draft, setDraft] = useState<BookingDraft>({})
  const [stepIndex, setStepIndex] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  // null = בתהליך; 'confirmed' = נקבע מיד; 'pending' = בקשה מיוחדת (שיקומי)
  const [submitted, setSubmitted] = useState<null | 'confirmed' | 'pending'>(
    null,
  )

  const availability = useAvailability(draft.service?.slug)

  const healthDeclared = healthCurrent(profile?.health_declared_at)
  // שאלון היכרות: רק למי שעוד לא הזמינה אף שיעור ולא מילאה. שגיאה = מדלגים
  const [needsIntake, setNeedsIntake] = useState(false)
  useEffect(() => {
    if (!profile?.id) return
    let active = true
    Promise.all([
      supabase.from('bookings').select('id').eq('client_id', profile.id).limit(1),
      supabase.from('intake_answers').select('client_id').eq('client_id', profile.id),
    ]).then(([b, i]) => {
      if (active && !b.error && !i.error) setNeedsIntake(!b.data?.length && !i.data?.length)
    })
    return () => {
      active = false
    }
  }, [profile?.id])
  // שירות מיוחד שדורש אישור/תיאום ידני (כרגע: שיקומי) במקום הזמנה מיידית
  const requiresApproval = Boolean(draft.service?.requires_approval)
  const homeSurcharge = pricing?.home_surcharge ?? 0
  const serviceAreas = pricing?.service_areas ?? []

  const amount = draft.service
    ? (draft.service.base_price ?? 0) +
      (draft.location === 'client_home' ? homeSurcharge : 0)
    : 0

  const steps = useMemo<StepId[]>(() => {
    if (!draft.service) return ['service']
    const list: StepId[] = ['service']
    if (draft.service.slug === 'mat') list.push('location')
    list.push('datetime')
    if (!healthDeclared) list.push('health')
    if (needsIntake) list.push('intake')
    list.push('summary')
    return list
  }, [draft.service, healthDeclared, needsIntake])

  const current = steps[Math.min(stepIndex, steps.length - 1)] ?? 'service'

  const selectService = useCallback((service: Service) => {
    // איפוס downstream + פתרון מיקום אוטומטי לפי השירות (סעיף 6.1)
    const location: BookingLocation | undefined =
      service.slug === 'equipment' || service.slug === 'rehab'
        ? 'tal_kfar_yona'
        : undefined
    setDraft({ service, location })
    setStepIndex(1)
  }, [])

  // preselect דרך ?service=slug (מכרטיס בעמוד הבית)
  useEffect(() => {
    const slug = params.get('service')
    if (!slug || draft.service || !services) return
    const match = services.find((s) => s.slug === slug)
    if (!match) return
    selectService(match)
    // מזרן באורנית מדלג על שלב המיקום; ביקור בית עדיין צריך כתובת
    const location = params.get('location')
    if (match.slug === 'mat' && (location === 'tal_oranit' || location === 'client_home')) {
      setDraft({ service: match, location })
      if (location === 'tal_oranit') setStepIndex(2)
    }
  }, [params, services, draft.service, selectService])

  // ?slot=<availability id> (מעמוד הבית): המועד כבר נבחר, מדלגים עליו
  const slotApplied = useRef(false)
  useEffect(() => {
    const id = params.get('slot')
    if (!id || slotApplied.current || !draft.service || !availability.slots) return
    slotApplied.current = true
    const slot = availability.slots.find((s) => s.id === id)
    if (!slot) {
      toast.error('המועד הזה כבר לא פנוי. אפשר לבחור מועד אחר.')
      return
    }
    setDraft((d) => ({ ...d, date: slot.date, startTime: slot.start_time, availabilityId: slot.id }))
    // חסרים מיקום או כתובת? נשארים בשלב המיקום, והוא ידלג קדימה
    if (draft.location && draft.location !== 'client_home') {
      setStepIndex(steps.indexOf('datetime') + 1)
    }
  }, [params, draft.service, draft.location, availability.slots, steps, toast])

  function goNext() {
    setStepIndex((i) => Math.min(i + 1, steps.length - 1))
  }

  function leaveLocation() {
    if (params.get('slot') && draft.availabilityId) {
      setStepIndex(steps.indexOf('datetime') + 1)
    } else goNext()
  }

  function goBack() {
    setStepIndex((i) => i - 1)
  }

  function pickDate(date: string) {
    setDraft((d) => ({ ...d, date, startTime: undefined, availabilityId: undefined }))
  }

  function pickSlot(slot: Availability) {
    setDraft((d) => ({
      ...d,
      date: slot.date,
      startTime: slot.start_time,
      availabilityId: slot.id,
    }))
    goNext()
  }

  // הזמנת שיעור דרך Edge Function `create-booking` (service_role — RLS חוסם
  // כתיבת bookings מהדפדפן). שיעור רגיל נקבע מיד (approved+booked); שיעור מיוחד
  // (שיקומי) נשמר כ-pending לתיאום טלפוני. בלי רשומות תשלום.
  async function handleSubmit() {
    if (!draft.service || !draft.availabilityId || submitting) return
    setSubmitting(true)
    const { data, error } = await supabase.functions.invoke('create-booking', {
      body: {
        serviceId: draft.service.id,
        availabilityId: draft.availabilityId,
        location: draft.location,
        address: draft.address ?? null,
        notes:
          [
            draft.location === 'client_home' && draft.arrival?.trim()
              ? `הגעה: ${draft.arrival.trim()}`
              : '',
            draft.notes?.trim(),
          ]
            .filter(Boolean)
            .join('\n') || null,
      },
    })
    setSubmitting(false)

    if (error || !data?.id) {
      let code = ''
      try {
        const res = (error as { context?: Response } | null)?.context
        if (res) code = (await res.json())?.error ?? ''
      } catch {
        /* תקלת רשת/פרסינג — נופלים להודעה כללית */
      }
      toast.error(
        code === 'slot_taken'
          ? 'המועד הזה כבר נתפס. אפשר לבחור מועד אחר.'
          : 'ההזמנה נכשלה. אפשר לנסות שוב.',
      )
      return
    }

    const pending = data.status === 'pending'
    setSubmitted(pending ? 'pending' : 'confirmed')
    toast.success(pending ? 'הבקשה נשלחה ✓' : 'השיעור נקבע ✓')
  }

  if (submitted) {
    const pending = submitted === 'pending'
    return (
      <AppShell>
      <div className="mx-auto flex w-full max-w-md flex-col px-5 py-10">
        <div className="text-center animate-slide-up">
          <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-accent-soft text-3xl text-accent">
            {pending ? '📞' : '🌿'}
          </div>
          <h1 className="text-2xl font-extrabold text-ink">
            {pending ? 'קיבלנו את הבקשה' : 'השיעור נקבע!'}
          </h1>
          <p className="mt-2 text-sm text-muted">
            {pending
              ? 'טל תיצור איתך קשר טלפוני לתיאום השיעור השיקומי.'
              : 'השיעור מופיע ב"השיעורים שלי" תחת שיעורים קרובים. נתראה!'}
          </p>
        </div>

        {/* תשלום מראש — אופציונלי, רק לשיעור שנקבע (לא לבקשה מיוחדת) */}
        {!pending && draft.service && (
          <BitPrepay
            serviceSlug={draft.service.slug}
            amount={amount}
            links={paymentLinks}
          />
        )}

        <Button
          variant="ghost"
          fullWidth
          className="mt-8"
          onClick={() => navigate(pending ? '/' : '/my')}
        >
          {pending ? 'חזרה לעמוד הבית' : 'לשיעורים שלי'}
        </Button>
      </div>
      </AppShell>
    )
  }

  const progress = ((stepIndex + 1) / steps.length) * 100

  return (
    <AppShell onBack={stepIndex > 0 ? goBack : undefined}>
      <div className="mx-auto flex w-full max-w-md items-center gap-3 px-5 pt-4">
        <div
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface"
          role="progressbar"
          aria-valuenow={stepIndex + 1}
          aria-valuemax={steps.length}
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300 ease-[var(--ease-out-soft)]"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="shrink-0 text-xs tabular-nums text-muted">
          {stepIndex + 1}/{steps.length}
        </span>
      </div>

      <div className="mx-auto w-full max-w-md px-5 pt-4">
        {current === 'service' && (
          <ServiceStep
            services={services}
            loading={servicesLoading}
            error={servicesError}
            selectedId={draft.service?.id}
            onSelect={selectService}
          />
        )}

        {current === 'location' && (
          <LocationStep
            location={draft.location}
            address={draft.address}
            serviceAreas={serviceAreas}
            onChoose={(location) =>
              setDraft((d) => ({
                ...d,
                location,
                address: location === 'client_home' ? d.address : undefined,
              }))
            }
            onAddressChange={(address) => setDraft((d) => ({ ...d, address }))}
            arrival={draft.arrival}
            onArrivalChange={(arrival) => setDraft((d) => ({ ...d, arrival }))}
            onNext={leaveLocation}
          />
        )}

        {current === 'datetime' && (
          <DateTimeStep
            availableDates={availability.availableDates}
            slotsForDate={availability.slotsForDate}
            selectedDate={draft.date}
            selectedSlotId={draft.availabilityId}
            durationMin={draft.service?.duration_min ?? 50}
            loading={availability.loading}
            error={availability.error}
            onPickDate={pickDate}
            onPickSlot={pickSlot}
          />
        )}
        {current === 'datetime' && draft.service && draft.location && (
          <WaitlistButton service={draft.service.slug} location={draft.location} />
        )}

        {/* שלב שהושלם יוצא מהרשימה, ולכן לא מקדמים את האינדקס */}
        {current === 'health' && <HealthStep onDone={() => {}} />}
        {current === 'intake' && <IntakeStep onDone={() => setNeedsIntake(false)} />}

        {current === 'summary' && (
          <SummaryStep
            draft={draft}
            amount={amount}
            requiresApproval={requiresApproval}
            submitting={submitting}
            onNotesChange={(notes) => setDraft((d) => ({ ...d, notes }))}
            onSubmit={handleSubmit}
          />
        )}
      </div>
    </AppShell>
  )
}
