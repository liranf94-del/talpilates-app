/** מסך פתיחה בזמן בדיקת חיבור — skeleton, לא ספינר ריק. */
export function AppSplash() {
  return (
    <div className="grid min-h-svh place-items-center bg-bg">
      <div className="flex flex-col items-center gap-4 animate-fade-in">
        <div className="grid h-16 w-16 place-items-center rounded-3xl bg-accent text-2xl font-extrabold text-accent-ink shadow-soft">
          טל
        </div>
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      </div>
    </div>
  )
}
