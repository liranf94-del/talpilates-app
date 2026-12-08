import { useEffect, useState } from 'react'

const DESKTOP = '(min-width: 64rem)' // lg

/** האם המסך ברוחב מחשב (lg ומעלה). מתעדכן כשהחלון משתנה. */
export function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches)
  useEffect(() => {
    const query = window.matchMedia(DESKTOP)
    const update = () => setDesktop(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return desktop
}
