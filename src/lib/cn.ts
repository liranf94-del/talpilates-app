/** מאחד class names, מתעלם מ-falsy. גרסה מינימלית של clsx (בלי תלות). */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
