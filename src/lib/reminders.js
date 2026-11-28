// Reminder rules. An "alert" is anything that wants attention at a given time.
import { addDays, nextOccurrence, parseISO, toStamp } from './date.js'
import { isClosed } from './model.js'

/** Reminders you set yourself, on their own or on a task. */
function personal(state) {
  return [
    ...state.reminders
      .filter((r) => !r.done)
      .map((r) => ({
        key: `reminder:${r.id}`,
        kind: 'reminder',
        id: r.id,
        title: r.text,
        at: r.snoozeUntil || r.at,
        repeat: r.repeat,
      })),
    ...state.tasks
      .filter((t) => t.remindAt && t.status !== 'done')
      .map((t) => ({ key: `task:${t.id}`, kind: 'task', id: t.id, title: t.title, at: t.remindAt, repeat: 'none' })),
  ]
}

const byTime = (a, b) => a.at.localeCompare(b.at)
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Alerts the app raises by itself: release dates and the daily summary. */
function automatic(state, now) {
  const day = now.slice(0, 10)
  const { summaryOn, summaryTime, releaseAlerts } = state.settings
  const out = []
  if (releaseAlerts) {
    for (const r of state.releases) {
      if (isClosed(r) || !r.date) continue
      const when = r.date === day ? 'today' : r.date === addDays(day, 1) ? 'tomorrow' : ''
      if (!when) continue
      const open = r.checklist.filter((c) => !c.done).length
      out.push({
        key: `release:${r.id}:${r.date}:${when}`,
        kind: 'release',
        id: r.id,
        title: `${r.name} releases ${when}${open ? `: ${count(open, 'check')} open` : ''}`,
        at: `${day}T${summaryTime}`,
      })
    }
  }
  if (summaryOn) {
    const open = state.tasks.filter((t) => t.status !== 'done' && t.due)
    const due = open.filter((t) => t.due === day).length
    const late = open.filter((t) => t.due < day).length
    if (due || late) {
      out.push({
        key: `summary:${day}`,
        kind: 'summary',
        id: day,
        title: `Today: ${count(due, 'task')} due, ${late} overdue`,
        at: `${day}T${summaryTime}`,
      })
    }
  }
  return out.flatMap((a) => {
    const saved = state.alertState[a.key]
    return saved?.dismissed ? [] : [{ ...a, at: saved?.until || a.at }]
  })
}

export const dueAlerts = (state, now) =>
  [...personal(state), ...automatic(state, now)].filter((a) => a.at <= now).sort(byTime)

export const upcomingAlerts = (state, now) => personal(state).filter((a) => a.at > now).sort(byTime)

/** The first repeat of a reminder that falls after `after`. */
export function nextReminder(at, repeat, after, anchorDay) {
  const time = at.slice(10)
  let day = at.slice(0, 10)
  const anchor = anchorDay || parseISO(day).getDate()
  do {
    day = nextOccurrence(day, repeat, day, anchor)
  } while (day + time <= after)
  return day + time
}

const keep = (alertState, key, value) =>
  // Old entries are of no further use, so only the latest are kept.
  Object.fromEntries([...Object.entries(alertState).filter(([k]) => k !== key), [key, value]].slice(-60))

/** Mark as handled. A repeating reminder moves on to its next time. */
export function dismissAlert(state, alert, now) {
  if (alert.kind === 'task') {
    return { ...state, tasks: state.tasks.map((t) => (t.id === alert.id ? { ...t, remindAt: '' } : t)) }
  }
  if (alert.kind === 'reminder') {
    return {
      ...state,
      reminders: state.reminders.map((r) => {
        if (r.id !== alert.id) return r
        if (r.repeat === 'none') return { ...r, done: true, snoozeUntil: '' }
        const anchor = r.repeatDay || parseISO(r.at.slice(0, 10)).getDate()
        const after = r.at > now ? r.at : now
        return { ...r, at: nextReminder(r.at, r.repeat, after, anchor), repeatDay: anchor, snoozeUntil: '' }
      }),
    }
  }
  return { ...state, alertState: keep(state.alertState, alert.key, { dismissed: true }) }
}

export function snoozeAlert(state, alert, until) {
  if (alert.kind === 'task') {
    return { ...state, tasks: state.tasks.map((t) => (t.id === alert.id ? { ...t, remindAt: until } : t)) }
  }
  if (alert.kind === 'reminder') {
    return { ...state, reminders: state.reminders.map((r) => (r.id === alert.id ? { ...r, snoozeUntil: until } : r)) }
  }
  return { ...state, alertState: keep(state.alertState, alert.key, { until }) }
}

// Calendar export (.ics), so that a calendar app can remind you while Daily Work is closed.
const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
const icsTime = (stamp) => `${stamp.replace(/[-:]/g, '')}00`

function icsRule(repeat, anchor) {
  if (repeat === 'daily') return 'RRULE:FREQ=DAILY'
  if (repeat === 'weekdays') return 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
  if (repeat === 'weekly') return 'RRULE:FREQ=WEEKLY'
  if (repeat !== 'monthly') return ''
  if (anchor <= 28) return `RRULE:FREQ=MONTHLY;BYMONTHDAY=${anchor}`
  // Short months use their last day.
  const days = Array.from({ length: anchor - 27 }, (_, i) => 28 + i).join(',')
  return `RRULE:FREQ=MONTHLY;BYMONTHDAY=${days};BYSETPOS=-1`
}

// The format limits a line to 75 bytes; longer ones continue on lines that start with a space.
function fold(line) {
  const encoder = new TextEncoder()
  let out = ''
  let size = 0
  for (const ch of line) {
    const bytes = encoder.encode(ch).length
    if (size + bytes > 74) {
      out += '\r\n '
      size = 1
    }
    out += ch
    size += bytes
  }
  return out
}

export function calendarEvents(state, now) {
  const events = personal(state)
    .filter((a) => a.at > now || a.repeat !== 'none')
    .map((a) => {
      const r = a.kind === 'reminder' && state.reminders.find((x) => x.id === a.id)
      const start = r ? r.at : a.at
      return { uid: a.key, title: a.title, start, rule: icsRule(a.repeat, r?.repeatDay || Number(start.slice(8, 10))) }
    })
  for (const r of state.releases) {
    const start = `${r.date}T${state.settings.summaryTime}`
    if (!isClosed(r) && r.date && start > now) {
      events.push({ uid: `release:${r.id}`, title: `Release ${r.name}`, start, rule: '' })
    }
  }
  return events
}

export function toICS(state, now) {
  const stamp = icsTime(toStamp(new Date()))
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Daily Work//Reminders//EN',
    ...calendarEvents(state, now).flatMap((e) => [
      'BEGIN:VEVENT',
      `UID:${e.uid}@daily-work`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsTime(e.start)}`,
      'DURATION:PT15M',
      `SUMMARY:${icsText(e.title)}`,
      ...(e.rule ? [e.rule] : []),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsText(e.title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}
