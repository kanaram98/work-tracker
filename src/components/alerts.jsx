import { Bell, CalendarClock, CheckSquare, Repeat, Rocket, Trash2 } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { addDays, addMinutes, fmtStamp, nowStamp, today } from '../lib/date.js'
import { dismissAlert, snoozeAlert } from '../lib/reminders.js'
import { REPEATS, labelOf } from '../lib/model.js'
import { go } from '../lib/browser.js'

const ICONS = { reminder: Bell, task: CheckSquare, release: Rocket, summary: CalendarClock }

const snoozeTime = {
  '10m': () => addMinutes(nowStamp(), 10),
  '1h': () => addMinutes(nowStamp(), 60),
  tomorrow: () => `${addDays(today(), 1)}T09:00`,
}

export function AlertList({ alerts, upcoming, onEdit }) {
  const { state, setState, editTask, remove } = useApp()
  const open = (a) => {
    if (a.kind === 'task') editTask(state.tasks.find((t) => t.id === a.id))
    else if (a.kind === 'release') go(`releases/${a.id}`)
    else if (a.kind === 'summary') go('tasks/open')
    else if (onEdit) onEdit(state.reminders.find((r) => r.id === a.id))
    else go('reminders')
  }

  return (
    <ul className="alerts">
      {alerts.map((a) => {
        const Icon = ICONS[a.kind]
        return (
          <li key={a.key}>
            <Icon size={17} />
            <button className="task-body" onClick={() => open(a)}>
              <span className="task-title">{a.title}</span>
              <span className="meta">
                <span className={upcoming ? '' : 'late'}>{fmtStamp(a.at)}</span>
                {a.repeat && a.repeat !== 'none' && (
                  <span className="inline">
                    <Repeat size={13} /> {labelOf(REPEATS, a.repeat)}
                  </span>
                )}
              </span>
            </button>
            {!upcoming && (
              <>
                <select
                  value=""
                  aria-label={`Snooze ${a.title}`}
                  onChange={(e) => {
                    const until = snoozeTime[e.target.value]()
                    setState((s) => snoozeAlert(s, a, until))
                  }}
                >
                  <option value="" disabled>
                    Snooze
                  </option>
                  <option value="10m">10 minutes</option>
                  <option value="1h">1 hour</option>
                  <option value="tomorrow">Tomorrow 9:00</option>
                </select>
                <button className="btn small" onClick={() => setState((s) => dismissAlert(s, a, nowStamp()))}>
                  {a.kind === 'reminder' ? 'Done' : 'Dismiss'}
                </button>
              </>
            )}
            {upcoming && a.kind === 'reminder' && (
              <button className="icon-btn" aria-label={`Delete ${a.title}`} onClick={() => remove('reminders', a.id, 'Reminder')}>
                <Trash2 size={15} />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
