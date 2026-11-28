import { useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, MessageSquare, Rocket } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { addDays, parseISO, toISO, today } from '../lib/date.js'
import { RELEASE_STATUSES, TASK_STATUSES, labelOf, sorters } from '../lib/model.js'
import { commentCounts, commentTime, completedOn, dayLog, dayLogText } from '../lib/comments.js'
import { findSprint } from '../lib/sprints.js'
import { copyText } from '../lib/browser.js'
import { Badge, Empty, Modal, PageHeader } from '../components/ui.jsx'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

const StatusBadge = ({ status }) => <Badge tone={`s-${status}`}>{labelOf(TASK_STATUSES, status)}</Badge>

/** A read-only view of one day: comments grouped by task, completed tasks and what was due. */
function DayPopup({ day, onClose }) {
  const { state, toast } = useApp()
  const log = dayLog(state, day)
  const done = completedOn(state, day)
  const due = state.tasks.filter((t) => t.due === day).sort(sorters.priority)
  const releases = state.releases.filter((r) => r.date === day)
  const updates = log.reduce((n, entry) => n + entry.comments.length, 0)
  const title = parseISO(day).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <Modal title={title} onClose={onClose} size="day-modal">
      <div className="day-scroll" tabIndex={0}>
        {log.length ? (
          <p className="muted">
            {plural(updates, 'update')} on {plural(log.length, 'task')}
          </p>
        ) : (
          <Empty icon={MessageSquare} title="No comments on this day">
            Comments you add to tasks appear under the day you wrote them.
          </Empty>
        )}
        {log.map(({ task, comments }) => (
          <section className="log-entry" key={task.id}>
            <strong>{task.title}</strong>
            <div className="meta">
              <StatusBadge status={task.status} />
              {findSprint(state, task.sprintId)?.name}
            </div>
            {comments.map((c) => (
              <div className="log-comment" key={c.id}>
                <small>{commentTime(c)}</small>
                <span className="comment-text">{c.text}</span>
              </div>
            ))}
          </section>
        ))}
        {!!done.length && (
          <>
            <h3>Completed this day</h3>
            <ul className="day-list">
              {done.map((t) => (
                <li key={t.id}>
                  <span className="grow">{t.title}</span>
                  {t.autoCompleted && <Badge>Closed with sprint</Badge>}
                </li>
              ))}
            </ul>
          </>
        )}
        {!!(due.length || releases.length) && (
          <>
            <h3>Due on this day</h3>
            <ul className="day-list">
              {releases.map((r) => (
                <li key={r.id}>
                  <Rocket size={15} />
                  <span className="grow">{r.name}</span>
                  <Badge tone={`r-${r.status}`}>{labelOf(RELEASE_STATUSES, r.status)}</Badge>
                </li>
              ))}
              {due.map((t) => (
                <li key={t.id}>
                  <span className="grow">{t.title}</span>
                  <StatusBadge status={t.status} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="modal-foot">
        {!!(log.length || done.length) && (
          <button
            className="btn ghost push-left"
            onClick={async () => toast((await copyText(dayLogText(state, day))) ? 'Work log copied' : 'Could not copy')}
          >
            <Copy size={15} /> Copy work log
          </button>
        )}
        <button className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  )
}

export default function Calendar() {
  const { state } = useApp()
  const now = today()
  const [month, setMonth] = useState(now.slice(0, 7))
  const [day, setDay] = useState('') // the date shown in the popup
  const first = `${month}-01`
  const start = addDays(first, -((parseISO(first).getDay() + 6) % 7))
  const m = parseISO(first)
  const length = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
  const cells = Math.ceil((((m.getDay() + 6) % 7) + length) / 7) * 7
  const counts = commentCounts(state)

  const shift = (n) => setMonth(toISO(new Date(m.getFullYear(), m.getMonth() + n, 1, 12)).slice(0, 7))

  return (
    <>
      <PageHeader title="Calendar" subtitle="Click a date to see what you did that day">
        <button className="icon-btn bordered" onClick={() => shift(-1)} aria-label="Previous month">
          <ChevronLeft size={18} />
        </button>
        <strong className="month">{m.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</strong>
        <button className="icon-btn bordered" onClick={() => shift(1)} aria-label="Next month">
          <ChevronRight size={18} />
        </button>
        <button className="btn ghost" onClick={() => setMonth(now.slice(0, 7))}>
          Today
        </button>
      </PageHeader>

      <div className="calendar">
        {DAYS.map((d) => (
          <div className="weekday" key={d}>
            {d}
          </div>
        ))}
        {Array.from({ length: cells }, (_, i) => {
          const d = addDays(start, i)
          const updates = counts[d]
          const items = [
            ...(updates ? [{ id: 'log', text: plural(updates, 'update'), type: 'log' }] : []),
            ...state.releases.filter((r) => r.date === d).map((r) => ({ id: r.id, text: r.name, type: 'release' })),
            ...state.tasks
              .filter((t) => t.due === d)
              .sort(sorters.priority)
              .map((t) => ({ id: t.id, text: t.title, type: t.status === 'done' ? 'done' : 'task' })),
          ]
          const cls = ['day', d.slice(0, 7) !== month && 'other', d === now && 'today', d === day && 'selected']
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={d}
              className={cls}
              onClick={() => setDay(d)}
              aria-label={`${d}, ${plural(updates ?? 0, 'update')}`}
              aria-haspopup="dialog"
            >
              <span className="num">{Number(d.slice(8))}</span>
              {items.slice(0, 3).map((x) => (
                <span key={x.id} className={`event ${x.type}`}>
                  {x.text}
                </span>
              ))}
              {items.length > 3 && <small>+{items.length - 3} more</small>}
            </button>
          )
        })}
      </div>

      {day && <DayPopup day={day} onClose={() => setDay('')} />}
    </>
  )
}
