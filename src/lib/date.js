// Dates are plain 'YYYY-MM-DD' strings in the user's local time zone.
const pad = (n) => String(n).padStart(2, '0')

export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
// Noon avoids daylight-saving surprises when adding days.
export const parseISO = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export const today = () => toISO(new Date())
// Reminder times are 'YYYY-MM-DDTHH:mm' in local time, so they compare as plain strings.
export const toStamp = (d) => `${toISO(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
export const nowStamp = () => toStamp(new Date())
export const isStamp = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)
export const addMinutes = (stamp, n) => {
  const d = new Date(stamp)
  d.setMinutes(d.getMinutes() + n)
  return toStamp(d)
}
export const fmtStamp = (stamp, now = today()) => `${fmtDate(stamp.slice(0, 10), now)}, ${stamp.slice(11)}`
export const addDays = (iso, n) => {
  const d = parseISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}
export const daysBetween = (from, to) => Math.round((parseISO(to) - parseISO(from)) / 86400000)
export const isWeekend = (iso) => [0, 6].includes(parseISO(iso).getDay())

export const prevWorkday = (iso) => {
  let d = addDays(iso, -1)
  while (isWeekend(d)) d = addDays(d, -1)
  return d
}

export function fmtDate(iso, now = today()) {
  if (!iso) return 'No date'
  const diff = daysBetween(now, iso)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const sameYear = iso.slice(0, 4) === now.slice(0, 4)
  return parseISO(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

export function countdown(iso, now = today()) {
  if (!iso) return 'Not scheduled'
  const n = daysBetween(now, iso)
  if (n === 0) return 'Due today'
  if (n > 0) return `${n} day${n === 1 ? '' : 's'} left`
  return `${-n} day${n === -1 ? '' : 's'} overdue`
}

function addMonth(iso, anchorDay) {
  const d = parseISO(iso)
  const first = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  first.setDate(Math.min(anchorDay, last))
  return toISO(first)
}

/** Next due date of a repeating task: the first occurrence after both `due` and `now`. */
export function nextOccurrence(due, repeat, now = today(), anchorDay) {
  let d = due || now
  const anchor = anchorDay || parseISO(d).getDate()
  do {
    if (repeat === 'daily') d = addDays(d, 1)
    else if (repeat === 'weekdays') {
      d = addDays(d, 1)
      while (isWeekend(d)) d = addDays(d, 1)
    } else if (repeat === 'weekly') d = addDays(d, 7)
    else if (repeat === 'monthly') d = addMonth(d, anchor)
    else return ''
  } while (d <= now)
  return d
}
