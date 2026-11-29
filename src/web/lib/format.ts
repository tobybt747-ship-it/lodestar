export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-GB').format(value)
}

export function relativeTime(iso: string | null, now = Date.now()): string {
  if (!iso) return 'never'
  const value = Date.parse(iso)
  if (!Number.isFinite(value)) return 'unknown'
  const seconds = Math.round((value - now) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 45) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (Math.abs(minutes) < 60) return `${Math.abs(minutes)}m ${minutes < 0 ? 'ago' : 'from now'}`
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return `${Math.abs(hours)}h ${hours < 0 ? 'ago' : 'from now'}`
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 30) return `${Math.abs(days)}d ${days < 0 ? 'ago' : 'from now'}`
  const months = Math.round(days / 30)
  return `${Math.abs(months)}mo ${months < 0 ? 'ago' : 'from now'}`
}

export function absoluteTime(iso: string | null): string {
  if (!iso) return 'Never'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown'
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function plural(value: number, singular: string, pluralForm?: string): string {
  return value === 1 ? singular : (pluralForm ?? `${singular}s`)
}

export function percent(value: number, total: number): number {
  if (total <= 0) return 0
  return Math.max(0, Math.min(1, value / total))
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
