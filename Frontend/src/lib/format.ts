export const LABEL = {
  moderate: 'Moderate',
  high: 'High',
  critical: 'Critical',
}
export const RANK = { moderate: 0, high: 1, critical: 2 }

export const ageDays = (e: { event_date: string | null }): number | null => {
  if (!e.event_date) return null

  const day = (n: number): string => {
    const d = new Date()
    d.setUTCDate(d.getUTCDate() - n)
    return d.toISOString().slice(0, 10)
  }
  const ms = new Date(day(0)).getTime() - new Date(e.event_date).getTime()
  return Math.round(ms / 864e5)
}

export const when = (e: { event_date: string | null }) => {
  const n = ageDays(e)
  if (n === null) return 'Date unknown'
  return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago`
}

export const longDate = (e: { event_date: string | null }) => {
  if (!e.event_date) return 'Date unknown'

  return new Date(`${e.event_date}T00:00:00Z`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export const nice = (t: string) => t.replace(/_/g, ' ')
