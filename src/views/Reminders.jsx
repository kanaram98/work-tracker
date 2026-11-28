import { useState } from 'react'
import { Bell, BellOff, CalendarPlus, Trash2 } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { addDays, addMinutes, fmtStamp, nowStamp, today } from '../lib/date.js'
import { calendarEvents, toICS, upcomingAlerts } from '../lib/reminders.js'
import { REPEATS, uid } from '../lib/model.js'
import { download } from '../lib/browser.js'
import { notify, permission } from '../lib/notify.js'
import { Card, Empty, Field, Modal, Options, PageHeader } from '../components/ui.jsx'
import { AlertList } from '../components/alerts.jsx'

const blank = () => ({ text: '', at: addMinutes(nowStamp(), 60), repeat: 'none' })

function nextMonday() {
  let d = addDays(today(), 1)
  while (new Date(`${d}T12:00`).getDay() !== 1) d = addDays(d, 1)
  return `${d}T09:00`
}

const PRESETS = [
  { label: 'In 15 minutes', at: () => addMinutes(nowStamp(), 15) },
  { label: 'In 1 hour', at: () => addMinutes(nowStamp(), 60) },
  { label: 'Tomorrow 9:00', at: () => `${addDays(today(), 1)}T09:00` },
  { label: 'Monday 9:00', at: nextMonday },
]

function ReminderForm({ initial, submitLabel, onSaved, children }) {
  const { setState, toast } = useApp()
  const [form, setForm] = useState(initial)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const submit = (e) => {
    e.preventDefault()
    const text = form.text.trim()
    if (!text) return
    const changedTime = form.at !== initial.at
    if ((!initial.id || changedTime) && form.at <= nowStamp()) {
      toast('Pick a time in the future')
      return
    }
    const reminder = {
      id: initial.id ?? uid(),
      text,
      at: form.at,
      repeat: form.repeat,
      repeatDay: changedTime ? 0 : (initial.repeatDay ?? 0),
      snoozeUntil: changedTime ? '' : (initial.snoozeUntil ?? ''),
      done: changedTime ? false : !!initial.done,
    }
    setState((s) => ({
      ...s,
      reminders: initial.id
        ? s.reminders.map((r) => (r.id === initial.id ? reminder : r))
        : [...s.reminders, reminder],
    }))
    toast(`Reminder set for ${fmtStamp(reminder.at)}`)
    if (!initial.id) setForm(blank())
    onSaved?.()
  }

  return (
    <form onSubmit={submit}>
      <div className="reminder-form">
        <input type="text" value={form.text} onChange={set('text')} placeholder="Remind me to…" aria-label="Reminder text" required />
        <input type="datetime-local" value={form.at} onChange={set('at')} aria-label="Reminder time" required />
        <select value={form.repeat} onChange={set('repeat')} aria-label="Repeat">
          <Options list={REPEATS} />
        </select>
        <button className="btn">{submitLabel}</button>
      </div>
      <div className="chips presets">
        {PRESETS.map((p) => (
          <button type="button" key={p.label} className="chip" onClick={() => setForm({ ...form, at: p.at() })}>
            {p.label}
          </button>
        ))}
      </div>
      {children}
    </form>
  )
}

function Permission() {
  const { toast } = useApp()
  const [value, setValue] = useState(permission)
  const enable = async () => {
    const result = await Notification.requestPermission()
    setValue(result)
    if (result === 'granted') notify('Notifications are on', 'test')
  }
  const test = async () => {
    if (!(await notify('This is a test reminder', 'test'))) toast('Could not show a notification')
  }
  const text = {
    default: 'Turn on notifications to be alerted while you work in other windows.',
    granted: 'Notifications are on.',
    denied: 'Notifications are blocked. Allow them for this site in your browser settings, then reload.',
    unsupported: 'This browser cannot show notifications. Reminders still appear inside the app.',
  }[value]

  return (
    <div className="banner">
      {value === 'granted' ? <Bell size={16} /> : <BellOff size={16} />}
      <span>
        {text} Daily Work must be open, in a tab or as the installed app, for reminders to fire.
      </span>
      {value === 'default' && (
        <button className="btn small" onClick={enable}>
          Turn on
        </button>
      )}
      {value === 'granted' && (
        <button className="btn small" onClick={test}>
          Send test
        </button>
      )}
    </div>
  )
}

export default function Reminders({ alerts }) {
  const { state, setState, remove, toast } = useApp()
  const [editing, setEditing] = useState(null)
  const upcoming = upcomingAlerts(state, nowStamp())
  const done = state.reminders.filter((r) => r.done).sort((a, b) => b.at.localeCompare(a.at))
  const setting = (key, value) => setState((s) => ({ ...s, settings: { ...s.settings, [key]: value } }))
  const exportCalendar = () => {
    if (!calendarEvents(state, nowStamp()).length) return toast('There is nothing upcoming to export')
    download('daily-work-reminders.ics', toICS(state, nowStamp()), 'text/calendar')
  }

  return (
    <>
      <PageHeader title="Reminders" subtitle="Never miss a follow-up or a release">
        <button className="btn ghost" onClick={exportCalendar}>
          <CalendarPlus size={15} /> Add to calendar
        </button>
      </PageHeader>

      <Permission />

      <Card title="New reminder">
        <ReminderForm initial={blank()} submitLabel="Set reminder" />
      </Card>

      <div className="columns">
        <div>
          {!!alerts.length && (
            <Card title="Due now" className="due-card">
              <AlertList alerts={alerts} onEdit={setEditing} />
            </Card>
          )}
          <Card title="Upcoming">
            {upcoming.length ? (
              <AlertList alerts={upcoming} upcoming onEdit={setEditing} />
            ) : (
              <Empty icon={Bell} title="Nothing scheduled">
                Set a reminder above, or choose “Remind me” on a task.
              </Empty>
            )}
          </Card>
        </div>
        <div>
          <Card title="Automatic reminders">
            <label className="switch">
              <input type="checkbox" checked={state.settings.summaryOn} onChange={(e) => setting('summaryOn', e.target.checked)} />
              Daily summary of due and overdue tasks
            </label>
            <label className="switch">
              <input type="checkbox" checked={state.settings.releaseAlerts} onChange={(e) => setting('releaseAlerts', e.target.checked)} />
              Releases: the day before and on the day
            </label>
            <Field label="Time for both">
              <input type="time" value={state.settings.summaryTime} onChange={(e) => e.target.value && setting('summaryTime', e.target.value)} />
            </Field>
            <p className="muted">
              For alerts while the app is closed, use “Add to calendar” and open the file in your calendar app. Export
              again after changes, and check that your calendar keeps the alerts.
            </p>
          </Card>
          {!!done.length && (
            <Card title="Completed">
              <ul className="alerts">
                {done.slice(0, 10).map((r) => (
                  <li key={r.id}>
                    <button className="task-body" onClick={() => setEditing(r)}>
                      <span className="task-title muted">{r.text}</span>
                      <span className="meta">{fmtStamp(r.at)}</span>
                    </button>
                    <button className="icon-btn" aria-label={`Delete ${r.text}`} onClick={() => remove('reminders', r.id, 'Reminder')}>
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {editing && (
        <Modal title="Edit reminder" onClose={() => setEditing(null)}>
          <ReminderForm initial={editing} submitLabel="Save" onSaved={() => setEditing(null)}>
            <div className="modal-foot">
              <button
                type="button"
                className="btn ghost danger-text"
                onClick={() => {
                  remove('reminders', editing.id, 'Reminder')
                  setEditing(null)
                }}
              >
                <Trash2 size={15} /> Delete
              </button>
            </div>
          </ReminderForm>
        </Modal>
      )}
    </>
  )
}
