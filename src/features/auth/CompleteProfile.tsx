import { useState } from 'react'
import { Button, Input, useToast } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { saveLead } from '@/lib/lead'
import { supabase } from '@/lib/supabase'

/** הרשמה: נאסף שם + טלפון פעם אחת אחרי כניסה ראשונה (כשאין profile). */
export function CompleteProfile() {
  const { session, refreshProfile } = useAuth()
  const toast = useToast()
  const meta = session?.user.user_metadata ?? {}
  const [fullName, setFullName] = useState<string>(
    (meta.full_name as string) ?? (meta.name as string) ?? '',
  )
  const [phone, setPhone] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({})

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (fullName.trim().length < 2) next.name = 'נא להזין שם מלא'
    if (!/^0\d{8,9}$/.test(phone.replace(/[-\s]/g, '')))
      next.phone = 'מספר טלפון לא תקין'
    setErrors(next)
    if (Object.keys(next).length) return

    setSaving(true)
    const { error } = await supabase.from('profiles').upsert({
      id: session!.user.id,
      full_name: fullName.trim(),
      phone: phone.replace(/[-\s]/g, ''),
      email: session!.user.email ?? null,
    })
    setSaving(false)

    if (error) {
      toast.error('שמירה נכשלה. יש לנסות שוב.')
      return
    }
    await saveLead(session!.user.id)
    await refreshProfile()
    toast.success('הפרטים נשמרו 🎉')
  }

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-6 animate-fade-in">
        <h1 className="text-2xl font-extrabold text-ink">כמעט שם 👋</h1>
        <p className="mt-1 text-sm text-muted">
          רק כמה פרטים כדי שטל תדע מי קובע.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 animate-slide-up">
        <Input
          label="שם מלא"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={errors.name}
          required
        />
        <Input
          label="טלפון"
          type="tel"
          inputMode="tel"
          dir="ltr"
          autoComplete="tel"
          placeholder="0501234567"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          error={errors.phone}
          required
        />
        <Button type="submit" fullWidth size="lg" loading={saving}>
          המשך
        </Button>
      </form>
    </div>
  )
}
