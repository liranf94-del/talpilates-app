/** שורת נסיעה בין מקומות. */
export function TravelRow({ to, minutes }: { to: string; minutes?: number }) {
  return (
    <div className="flex min-h-8 items-center border-t border-dashed border-line text-xs font-semibold text-travel">
      נסיעה {to}
      {minutes ? ` · ${minutes} דק׳` : null}
    </div>
  )
}
