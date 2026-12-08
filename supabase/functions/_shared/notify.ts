// ============================================================================
// טל פילאטיס — עזר התראות מייל (Resend), משותף ל-Edge Functions
// ----------------------------------------------------------------------------
// בטוח כשלא מוגדר: אם חסרים מפתחות/נמען — מדלג ומלוגג, לא זורק. שגיאות שליחה
// נתפסות ומלוגגות בשרת בלבד, כדי שלעולם לא יפילו את הפעולה שקראה לו.
// env: RESEND_API_KEY, NOTIFICATION_FROM_EMAIL,
//      ADMIN_NOTIFICATION_EMAIL (יעד התראת האדמין).
// ============================================================================

// ---- שליחה גנרית ----
async function sendEmail(
  to: string,
  subject: string,
  html: string,
): Promise<boolean> {
  const apiKey = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('NOTIFICATION_FROM_EMAIL')
  if (!apiKey || !from || !to) {
    console.log(
      `[notify] מדלג על מייל "${subject}" — חסר RESEND_API_KEY/NOTIFICATION_FROM_EMAIL/נמען`,
    )
    return false
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    })
    if (!res.ok) {
      console.error(
        '[notify] שליחת המייל נכשלה:',
        res.status,
        await res.text().catch(() => ''),
      )
    }
    return res.ok
  } catch (err) {
    // לעולם לא להפיל את הפעולה הקוראת — רק לוג בשרת
    console.error('[notify] שגיאת שליחת מייל:', err)
    return false
  }
}

// ---- בלוקי HTML משותפים ----
function esc(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string,
  )
}

function row(label: string, value: string): string {
  return `<tr><td style="padding:6px 0;color:#8A8178;font-size:14px;white-space:nowrap;">${esc(label)}</td><td style="padding:6px 0 6px 12px;color:#2C2014;font-size:14px;font-weight:600;text-align:left;">${esc(value)}</td></tr>`
}

function cta(href: string, label: string): string {
  if (!href) {
    return `<p style="margin-top:20px;color:#8A8178;font-size:14px;">להיכנס לאפליקציה לפרטים נוספים.</p>`
  }
  return `<a href="${esc(href)}" style="display:inline-block;margin-top:20px;background:#3E7C78;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:12px;font-weight:700;font-size:15px;">${esc(label)}</a>`
}

/** מעטפת מייל אחידה — RTL עברית, פלטת המותג. */
function shell(heading: string, intro: string, body: string): string {
  return `<!doctype html><html dir="rtl" lang="he"><body style="margin:0;background:#FAF6F1;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:480px;margin:0 auto;padding:24px;">
    <div style="background:#ffffff;border-radius:18px;padding:24px;">
      <h1 style="margin:0 0 4px;font-size:20px;color:#2C2014;">${esc(heading)}</h1>
      <p style="margin:0 0 16px;color:#8A8178;font-size:14px;">${esc(intro)}</p>
      ${body}
    </div>
    <p style="text-align:center;color:#8A8178;font-size:12px;margin-top:16px;">טל פילאטיס</p>
  </div>
  </body></html>`
}

function table(rows: string): string {
  return `<table style="width:100%;border-collapse:collapse;">${rows}</table>`
}

// ============================================================================
// 1) התראת אדמין — בקשת שיעור חדשה (יעד: ADMIN_NOTIFICATION_EMAIL)
// ============================================================================
export interface NewBookingEmail {
  clientName: string
  clientPhone: string
  serviceName: string
  dateText: string
  timeText: string
  locationText: string
  notes: string | null
  adminUrl: string
}

export async function sendNewBookingEmail(data: NewBookingEmail): Promise<void> {
  const to = Deno.env.get('ADMIN_NOTIFICATION_EMAIL') ?? ''
  const body =
    table(
      row('שם', data.clientName) +
        row('טלפון', data.clientPhone) +
        row('שירות', data.serviceName) +
        row('תאריך', data.dateText) +
        row('שעה', data.timeText) +
        row('מיקום', data.locationText) +
        (data.notes ? row('הערה', data.notes) : ''),
    ) + cta(data.adminUrl, 'צפייה בבקשה')
  await sendEmail(
    to,
    'בקשת שיעור חדשה התקבלה',
    shell('בקשת שיעור חדשה', 'התקבלה בקשה חדשה הממתינה לאישורך.', body),
  )
}

// ============================================================================
// 1b) שיעור רגיל נקבע מיד (confirm-on-book) — מייל לטל + מייל ללקוחה
// ============================================================================
export interface ConfirmedAdminEmail {
  clientName: string
  clientPhone: string
  serviceName: string
  dateText: string
  timeText: string
  locationText: string
  notes: string | null
  adminUrl: string
}

export async function sendBookingConfirmedToAdmin(
  data: ConfirmedAdminEmail,
): Promise<void> {
  const to = Deno.env.get('ADMIN_NOTIFICATION_EMAIL') ?? ''
  const body =
    table(
      row('שם', data.clientName) +
        row('טלפון', data.clientPhone) +
        row('שירות', data.serviceName) +
        row('תאריך', data.dateText) +
        row('שעה', data.timeText) +
        row('מיקום', data.locationText) +
        (data.notes ? row('הערה', data.notes) : ''),
    ) + cta(data.adminUrl, 'צפייה ביומן')
  await sendEmail(
    to,
    'שיעור חדש נקבע',
    shell('שיעור חדש נקבע', 'נקבע שיעור חדש ביומן.', body),
  )
}

export interface ConfirmedClientEmail {
  clientName: string
  serviceName: string
  dateText: string
  timeText: string
  locationText: string
  myLessonsUrl: string
}

export async function sendBookingConfirmedToClient(
  to: string,
  data: ConfirmedClientEmail,
): Promise<void> {
  const body =
    table(
      row('שירות', data.serviceName) +
        row('תאריך', data.dateText) +
        row('שעה', data.timeText) +
        row('מיקום', data.locationText),
    ) + cta(data.myLessonsUrl, 'צפייה בשיעורים שלי')
  await sendEmail(
    to,
    'השיעור שלך נקבע',
    shell(
      `השיעור שלך נקבע${data.clientName ? `, ${data.clientName}` : ''} 🌿`,
      'נתראה! הפרטים מופיעים גם ב"השיעורים שלי".',
      body,
    ),
  )
}

// ============================================================================
// 1c) לטל — לקוחה ביטלה שיעור (כולל אם זה ביטול מאוחר בחיוב מלא)
// ============================================================================
export interface CancelledAdminEmail {
  clientName: string
  clientPhone: string
  serviceName: string
  dateText: string
  timeText: string
  late: boolean
  feeAmount: number
  adminUrl: string
}

export async function sendBookingCancelledToAdmin(
  data: CancelledAdminEmail,
): Promise<void> {
  const to = Deno.env.get('ADMIN_NOTIFICATION_EMAIL') ?? ''
  const body =
    table(
      row('שם', data.clientName) +
        row('טלפון', data.clientPhone) +
        row('שירות', data.serviceName) +
        row('תאריך', data.dateText) +
        row('שעה', data.timeText) +
        row(
          'סוג ביטול',
          data.late ? 'ביטול מאוחר — חיוב מלא' : 'ביטול חינם (מעל 24 שעות)',
        ) +
        (data.late ? row('סכום לחיוב', `₪${data.feeAmount}`) : ''),
    ) + cta(data.adminUrl, 'צפייה ביומן')
  await sendEmail(
    to,
    'שיעור בוטל',
    shell(
      'שיעור בוטל',
      data.late
        ? 'הלקוחה ביטלה — ביטול מאוחר, השיעור מחויב במלואו.'
        : 'הלקוחה ביטלה את השיעור.',
      body,
    ),
  )
}

// ============================================================================
// 1d) ללקוחה — טל ביטלה את השיעור (ביטול ע"י טל)
// ============================================================================
export interface AdminCancelledClientEmail {
  clientName: string
  serviceName: string
  dateText: string
  timeText: string
  bookUrl: string
}

export async function sendBookingCancelledByAdminToClient(
  to: string,
  data: AdminCancelledClientEmail,
): Promise<void> {
  const body =
    `<p style="margin:0 0 12px;color:#2C2014;font-size:14px;line-height:1.6;">טל נאלצה לבטל את השיעור (${esc(data.serviceName)}, ${esc(data.dateText)}, ${esc(data.timeText)}). מתנצלים על אי-הנוחות — אפשר לבחור מועד אחר באפליקציה.</p>` +
    cta(data.bookUrl, 'בחירת מועד אחר')
  await sendEmail(
    to,
    'השיעור בוטל',
    shell(
      `עדכון לגבי השיעור${data.clientName ? `, ${data.clientName}` : ''}`,
      'השיעור בוטל על ידי טל.',
      body,
    ),
  )
}

// ============================================================================
// 2) ללקוחה — השיעור אושר
// ============================================================================
export interface ApprovedEmail {
  clientName: string
  serviceName: string
  dateText: string
  timeText: string
  locationText: string // תווית + כתובת מדויקת (רק לאחר אישור)
  myLessonsUrl: string
}

export async function sendBookingApprovedEmail(
  to: string,
  data: ApprovedEmail,
): Promise<void> {
  const body =
    table(
      row('שירות', data.serviceName) +
        row('תאריך', data.dateText) +
        row('שעה', data.timeText) +
        row('מיקום', data.locationText),
    ) + cta(data.myLessonsUrl, 'צפייה בשיעורים שלי')
  await sendEmail(
    to,
    'השיעור שלך אושר',
    shell(
      `אישרנו את השיעור${data.clientName ? `, ${data.clientName}` : ''} 🌿`,
      'טל אישרה את השיעור — נתראה!',
      body,
    ),
  )
}

// ============================================================================
// 3) ללקוחה — הבקשה לא אושרה (עדין ומקצועי)
// ============================================================================
export interface DeclinedEmail {
  clientName: string
  serviceName: string
  dateText: string
  timeText: string
  bookUrl: string
}

export async function sendBookingDeclinedEmail(
  to: string,
  data: DeclinedEmail,
): Promise<void> {
  const body =
    `<p style="margin:0 0 12px;color:#2C2014;font-size:14px;line-height:1.6;">המועד שביקשת (${esc(data.serviceName)}, ${esc(data.dateText)}, ${esc(data.timeText)}) לא התאים הפעם. נשמח לראות אותך במועד אחר — יש עוד מועדים פנויים באפליקציה.</p>` +
    cta(data.bookUrl, 'בחירת מועד אחר')
  await sendEmail(
    to,
    'עדכון לגבי בקשת השיעור שלך',
    shell(
      `עדכון לגבי הבקשה${data.clientName ? `, ${data.clientName}` : ''}`,
      'הבקשה לא אושרה במועד שנבחר.',
      body,
    ),
  )
}

// ============================================================================
// ללקוחה — טל ביטלה יום שלם, עם הצעות למועד חלופי
// ============================================================================
export interface DayCancelledClientEmail extends AdminCancelledClientEmail {
  reason: string | null
  alternatives: string[]
}

export async function sendDayCancelledToClient(
  to: string,
  data: DayCancelledClientEmail,
): Promise<void> {
  const p = (text: string) =>
    `<p style="margin:0 0 12px;color:#2C2014;font-size:14px;line-height:1.6;">${esc(text)}</p>`
  const body =
    p(`טל נאלצה לבטל את השיעור (${data.serviceName}, ${data.dateText}, ${data.timeText}). לא יהיה חיוב.`) +
    (data.reason ? p(`מטל: ${data.reason}`) : '') +
    (data.alternatives.length
      ? p('מועדים פנויים קרובים:') + data.alternatives.map((a) => p(`• ${a}`)).join('')
      : '') +
    cta(data.bookUrl, 'בחירת מועד אחר')
  await sendEmail(
    to,
    'השיעור בוטל',
    shell(
      `עדכון לגבי השיעור${data.clientName ? `, ${data.clientName}` : ''}`,
      'השיעור בוטל על ידי טל.',
      body,
    ),
  )
}

// ============================================================================
// ללקוחה — תזכורת לפני שיעור (בלי כתובת) וחידוש כרטיסייה
// ============================================================================
export interface LessonReminderEmail {
  clientName: string
  serviceName: string
  when: string // "מחר" | "היום"
  dateText: string
  timeText: string
  locationText: string
  myLessonsUrl: string
}

export function sendLessonReminderEmail(
  to: string,
  data: LessonReminderEmail,
): Promise<boolean> {
  const body =
    table(
      row('שירות', data.serviceName) +
        row('תאריך', data.dateText) +
        row('שעה', data.timeText) +
        row('מיקום', data.locationText),
    ) + cta(data.myLessonsUrl, 'צפייה בשיעור או שינוי מועד')
  const subject = `תזכורת: שיעור ${data.when} ב-${data.timeText}`
  return sendEmail(
    to,
    subject,
    shell(
      `נתראה ${data.when}${data.clientName ? `, ${data.clientName}` : ''}`,
      'תזכורת לשיעור הקרוב שלך.',
      body,
    ),
  )
}

export function sendCardRenewalEmail(
  to: string,
  data: { clientName: string; packageUrl: string },
): Promise<boolean> {
  return sendEmail(
    to,
    'נשאר מפגש אחד בכרטיסייה',
    shell(
      `נשאר לך מפגש אחד${data.clientName ? `, ${data.clientName}` : ''}`,
      'אפשר לחדש את הכרטיסייה באפליקציה.',
      cta(data.packageUrl, 'לחבילות'),
    ),
  )
}

// ============================================================================
// החלפת מועד (לטל ולמתאמנת) ורשימת המתנה
// ============================================================================
export interface RescheduledEmail {
  clientName: string
  clientPhone: string
  serviceName: string
  oldText: string
  newText: string
  locationText: string
  myLessonsUrl: string
  adminUrl: string
}

export async function sendRescheduledEmails(
  clientEmail: string,
  data: RescheduledEmail,
): Promise<void> {
  const rows =
    row('שירות', data.serviceName) +
    row('מועד חדש', data.newText) +
    row('במקום', data.oldText) +
    row('מיקום', data.locationText)
  await sendEmail(
    Deno.env.get('ADMIN_NOTIFICATION_EMAIL') ?? '',
    'שיעור הוזז',
    shell(
      'שיעור הוזז',
      'המתאמנת החליפה מועד.',
      table(row('שם', data.clientName) + row('טלפון', data.clientPhone) + rows) +
        cta(data.adminUrl, 'צפייה ביומן'),
    ),
  )
  await sendEmail(
    clientEmail,
    'מועד השיעור שלך עודכן',
    shell(
      'המועד עודכן',
      'אלה הפרטים החדשים.',
      table(rows) + cta(data.myLessonsUrl, 'צפייה בשיעורים שלי'),
    ),
  )
}

export function sendWaitlistEmail(
  to: string,
  data: { clientName: string; slotText: string; bookUrl: string },
): Promise<boolean> {
  return sendEmail(
    to,
    'התפנה מועד',
    shell(
      `התפנה מועד${data.clientName ? `, ${data.clientName}` : ''}`,
      'מי שמזמינה ראשונה מקבלת.',
      table(row('מועד', data.slotText)) + cta(data.bookUrl, 'להזמנת המועד'),
    ),
  )
}
