/* Deadline maths and labels. All day boundaries use Europe/Skopje. */

export const SKOPJE_TZ = 'Europe/Skopje'

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: SKOPJE_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Today in Skopje as YYYY-MM-DD. */
export function todayKey(date = new Date()): string {
  return dayFormatter.format(date)
}

/** Day number of a YYYY-MM-DD string, timezone independent. */
export function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return Number.NaN
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

export function isoFromParts(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

export type DeadlineState = 'expired' | 'today' | 'soon' | 'open' | 'unknown'

export type DeadlineInfo = {
  state: DeadlineState
  days: number | null
  key: string
}

export function deadlineInfo(deadline?: string, now = new Date()): DeadlineInfo {
  if (!deadline) return { state: 'unknown', days: null, key: 'deadline.unknown' }
  const days = dayNumber(deadline) - dayNumber(todayKey(now))
  if (Number.isNaN(days)) return { state: 'unknown', days: null, key: 'deadline.unknown' }
  if (days < 0) return { state: 'expired', days, key: 'deadline.expired' }
  if (days === 0) return { state: 'today', days, key: 'deadline.today' }
  if (days === 1) return { state: 'soon', days, key: 'deadline.oneDay' }
  if (days <= 7) return { state: 'soon', days, key: 'deadline.days' }
  return { state: 'open', days, key: 'deadline.days' }
}

export function isActive(job: { deadline?: string; category: string }, now = new Date()): boolean {
  if (['cancelled', 'results', 'correction', 'extension'].includes(job.category)) return false
  if (!job.deadline) return true
  const info = deadlineInfo(job.deadline, now)
  return info.state !== 'expired'
}

export function closesWithin(job: { deadline?: string; category: string }, days: number, now = new Date()): boolean {
  const info = deadlineInfo(job.deadline, now)
  if (info.days === null) return false
  return info.days >= 0 && info.days <= days && isActive(job, now)
}

export function formatDate(isoDate: string | undefined, locale: string): string {
  if (!isoDate) return '—'
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  try {
    return new Intl.DateTimeFormat(locale === 'sq' ? 'sq-MK' : locale === 'mk' ? 'mk-MK' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, d)))
  } catch {
    return isoDate
  }
}

export function formatDateTime(timestamp: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale === 'sq' ? 'sq-MK' : locale === 'mk' ? 'mk-MK' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: SKOPJE_TZ,
    }).format(new Date(timestamp))
  } catch {
    return new Date(timestamp).toLocaleString()
  }
}

export function formatClock(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: SKOPJE_TZ,
    }).format(new Date(timestamp))
  } catch {
    return new Date(timestamp).toLocaleTimeString()
  }
}

export function relativeMinutes(timestamp: number, locale: string): string {
  const diff = Date.now() - timestamp
  if (diff < 60_000) return locale === 'sq' ? 'tani' : locale === 'mk' ? 'сега' : 'now'
  const minutes = Math.round(diff / 60_000)
  return locale === 'sq' ? `${minutes} min më parë` : locale === 'mk' ? `пред ${minutes} мин` : `${minutes} min ago`
}
