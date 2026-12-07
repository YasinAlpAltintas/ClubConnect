/** Helpers for calendar days without a time, as the API sends them (yyyy-MM-dd). */

/** The local calendar day of a date as yyyy-MM-dd. */
export function toDateOnly(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** The local calendar day `days` after `from`, as yyyy-MM-dd. */
export function addDays(from: Date, days: number): string {
  const next = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)
  return toDateOnly(next)
}

/** Formats yyyy-MM-dd for people, e.g. "14 Dec 2026", without shifting it through a time zone. */
export function formatDateOnly(value: string, locale: string): string {
  const [y, m, d] = value.split('-').map(Number)
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(y, m - 1, d))
}
