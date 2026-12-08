import { useState } from 'react'
import { Button, useToast } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import type { HealthDeclaration } from '@/lib/types'
import { StepHeading } from '../SelectCard'

interface HealthStepProps {
  onDone: () => void
}

/** הצהרת בריאות חד-פעמית — נשמרת ב-profiles ומדלגים עליה בפעמים הבאות. */
export function HealthStep({ onDone }: HealthStepProps) {
  const { session, profile, refreshProfile } = useAuth()
  const renewing = Boolean(profile?.health_declared_at)
  const toast = useToast()
  const [conditions, setConditions] = useState(profile?.health_declaration?.conditions ?? '')
  const [approved, setApproved] = useState(false)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!approved || !session) return
    setSaving(true)
    const declaration: HealthDeclaration = {
      conditions: conditions.trim() || undefined,
      approvedTerms: true,
    }
    const { error } = await supabase
      .from('profiles')
      .update({
        health_declaration: declaration,
        health_declared_at: new Date().toISOString(),
      })
      .eq('id', session.user.id)
    setSaving(false)
    if (error) {
      toast.error('שמירת ההצהרה נכשלה. יש לנסות שוב.')
      return
    }
    await refreshProfile()
    onDone()
  }

  return (
    <form onSubmit={handleSubmit} className="animate-slide-in">
      <StepHeading
        title="הצהרת בריאות"
        subtitle={renewing ? 'עברה שנה מההצהרה הקודמת. כדאי לעבור ולעדכן.' : 'כדי שטל תתאים את השיעור בהתאם.'}
      />

      <label className="block text-sm font-medium text-ink">
        מגבלות / פציעות / רקע רפואי{' '}
        <span className="font-normal text-muted">(לא חובה)</span>
      </label>
      <textarea
        value={conditions}
        onChange={(e) => setConditions(e.target.value)}
        rows={3}
        placeholder="למשל: כאבי גב תחתון, ניתוח ברך, הריון…"
        className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 text-[15px] text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
      />

      <label className="mt-4 flex items-start gap-3 rounded-2xl bg-surface p-3">
        <input
          type="checkbox"
          checked={approved}
          onChange={(e) => setApproved(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-accent)]"
        />
        <span className="text-sm text-ink">
          ידוע לי שמצב בריאותי מאפשר פעילות גופנית, ואעדכן את טל על כל שינוי
          רלוונטי במצב הבריאותי.
        </span>
      </label>

      <Button
        type="submit"
        fullWidth
        size="lg"
        className="mt-5"
        loading={saving}
        disabled={!approved}
      >
        אישור והמשך
      </Button>
    </form>
  )
}
