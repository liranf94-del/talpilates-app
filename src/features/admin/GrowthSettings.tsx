import { useEffect, useState } from 'react'
import { Button, Card, Input, Skeleton, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'

const feedUrl = (token: string) =>
  `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-calendar-feed?token=${token}`

/** קישור היומן הפרטי (ICS) וקישור הביקורת בגוגל. */
export function GrowthSettings() {
  const toast = useToast()
  const [token, setToken] = useState<string | null | undefined>(undefined)
  const [review, setReview] = useState<string | null>(null)
  const [busy, setBusy] = useState<null | 'token' | 'review'>(null)

  useEffect(() => {
    supabase.from('calendar_feed_tokens').select('token').maybeSingle()
      .then(({ data, error }) => {
        if (!error) setToken((data?.token as string | undefined) ?? null)
      })
    supabase.from('settings').select('value').eq('key', 'google_review_url').maybeSingle()
      .then(({ data, error }) => {
        if (!error) setReview(typeof data?.value === 'string' ? data.value : '')
      })
  }, [])

  async function createToken() {
    if (token && !window.confirm('הקישור הישן יפסיק לעבוד וצריך להוסיף את היומן מחדש. להמשיך?')) return
    setBusy('token')
    const next = crypto.randomUUID()
    const { error } = await supabase.from('calendar_feed_tokens').upsert({ id: true, token: next })
    setBusy(null)
    if (error) toast.error('יצירת הקישור נכשלה. אפשר לנסות שוב.')
    else setToken(next)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(feedUrl(token!))
      toast.success('הקישור הועתק')
    } catch {
      toast.error('ההעתקה נכשלה')
    }
  }

  async function saveReview() {
    const url = review!.trim()
    if (url && !url.startsWith('https://')) {
      toast.error('הקישור צריך להתחיל ב־https://')
      return
    }
    setBusy('review')
    const { error } = await supabase.from('settings').upsert({ key: 'google_review_url', value: url })
    setBusy(null)
    if (error) toast.error('השמירה נכשלה. אפשר לנסות שוב.')
    else toast.success('הקישור נשמר')
  }

  return (
    <>
      <Card className="mt-4" title="השיעורים ביומן של האייפון">
        <p className="text-sm text-muted">
          מוסיפים פעם אחת, והשיעורים מתעדכנים לבד (האייפון מרענן בקצב שלו). הקישור פרטי, לא לשתף.
        </p>
        {token === undefined ? (
          <Skeleton className="mt-3 h-11" />
        ) : token ? (
          <div className="mt-3 space-y-2">
            <a
              href={feedUrl(token).replace(/^https?:/, 'webcal:')}
              className="block rounded-[var(--radius-btn)] bg-black py-3 text-center text-sm font-semibold text-white"
            >
              הוספה ליומן
            </a>
            <Button variant="secondary" fullWidth onClick={() => void copy()}>
              העתקת הקישור
            </Button>
            <button type="button" className="w-full py-1 text-xs text-muted underline" onClick={() => void createToken()}>
              החלפת קישור
            </button>
          </div>
        ) : (
          <Button fullWidth className="mt-3" loading={busy === 'token'} onClick={() => void createToken()}>
            יצירת קישור
          </Button>
        )}
      </Card>

      <Card className="mt-4" title="ביקורות בגוגל">
        <p className="mb-3 text-sm text-muted">
          כשמדביקים כאן את קישור הביקורת, אחרי חמישה שיעורים תופיע תזכורת ב"לטיפול".
        </p>
        {review === null ? (
          <Skeleton className="h-20" />
        ) : (
          <>
            <Input
              label="קישור לכתיבת ביקורת"
              type="url"
              dir="ltr"
              value={review}
              onChange={(e) => setReview(e.target.value)}
            />
            <Button fullWidth className="mt-3" loading={busy === 'review'} onClick={() => void saveReview()}>
              שמירה
            </Button>
          </>
        )}
      </Card>
    </>
  )
}
