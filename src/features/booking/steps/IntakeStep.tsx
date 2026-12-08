import { useState } from 'react'
import { Button, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { StepHeading } from '../SelectCard'

const QUESTIONS = [
  { key: 'goals', label: 'מה חשוב לך להשיג?', placeholder: 'למשל: חיזוק הגב, יציבה, חזרה לכושר' },
  { key: 'injuries', label: 'יש פציעות או מגבלות?', placeholder: 'למשל: ברך, צוואר, אחרי לידה' },
  { key: 'experience', label: 'התאמנת בפילאטיס בעבר?', placeholder: 'למשל: שנה על מזרן, אף פעם' },
] as const

/** שאלון קצר לפני השיעור הראשון, טל רואה אותו לפני המפגש. */
export function IntakeStep({ onDone }: { onDone: () => void }) {
  const toast = useToast()
  const [answers, setAnswers] = useState({ goals: '', injuries: '', experience: '' })
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const { error } = await supabase.from('intake_answers').insert({
      goals: answers.goals.trim() || null,
      injuries: answers.injuries.trim() || null,
      experience: answers.experience.trim() || null,
    })
    setSaving(false)
    // 23505 = כבר מולא (למשל בחלון אחר)
    if (error && error.code !== '23505') {
      toast.error('השמירה נכשלה. יש לנסות שוב.')
      return
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit} className="animate-slide-in space-y-4">
      <StepHeading title="לפני השיעור הראשון" subtitle="כמה מילים כדי שטל תגיע מוכנה. לא חובה." />
      {QUESTIONS.map((q) => (
        <label key={q.key} className="block text-sm font-medium text-ink">
          {q.label}
          <textarea
            rows={2}
            maxLength={1000}
            value={answers[q.key]}
            onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))}
            placeholder={q.placeholder}
            className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 text-[15px] font-normal text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </label>
      ))}
      <Button type="submit" fullWidth size="lg" loading={saving}>
        המשך
      </Button>
    </form>
  )
}
