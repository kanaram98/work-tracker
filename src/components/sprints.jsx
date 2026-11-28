import { useState } from 'react'
import { AlertTriangle, Flag } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { countdown, daysBetween, today } from '../lib/date.js'
import { activeSprint, closePlan, sprintChecklist, sprintDates, sprintStats, suggestSprint } from '../lib/sprints.js'
import { TASK_STATUSES, labelOf } from '../lib/model.js'
import { go } from '../lib/browser.js'
import { Badge, Card, Field, Modal, Progress } from './ui.jsx'
import { SprintChecklist } from './checklist.jsx'

export const SPRINT_LABEL = { planned: 'Planned', active: 'Active', closed: 'Closed' }

export const SprintBadge = ({ status }) => <Badge tone={`sp-${status}`}>{SPRINT_LABEL[status]}</Badge>

/** Create a sprint, or edit one when `sprint` is given. */
export function SprintForm({ sprint, onClose }) {
  const { state, addSprint, saveSprint } = useApp()
  const [form, setForm] = useState(() => sprint ?? suggestSprint(state))
  const canStart = !sprint && !activeSprint(state)
  const [startNow, setStartNow] = useState(true)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const submit = (e) => {
    e.preventDefault()
    const name = form.name.trim()
    if (!name || !form.start || !form.end || form.end < form.start) return
    const fields = { name, goal: form.goal, start: form.start, end: form.end }
    if (sprint) saveSprint(sprint.id, fields)
    else addSprint(fields, canStart && startNow)
    onClose()
  }

  return (
    <Modal title={sprint ? 'Edit sprint' : 'New sprint'} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="grid-form">
          <Field label="Sprint name" wide>
            <input value={form.name} onChange={set('name')} autoFocus required />
          </Field>
          <Field label="Start date">
            <input type="date" value={form.start} onChange={set('start')} required />
          </Field>
          <Field label="End date">
            <input type="date" value={form.end} min={form.start} onChange={set('end')} required />
          </Field>
          <Field label="Sprint goal" wide>
            <textarea rows={3} value={form.goal} onChange={set('goal')} placeholder="What should this sprint achieve?" />
          </Field>
        </div>
        {canStart && (
          <label className="switch">
            <input type="checkbox" checked={startNow} onChange={(e) => setStartNow(e.target.checked)} />
            Start this sprint now
          </label>
        )}
        <div className="modal-foot">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn">{sprint ? 'Save sprint' : 'Create sprint'}</button>
        </div>
      </form>
    </Modal>
  )
}

/** Shown wherever a task cannot be added because there is no open sprint. */
export function NeedSprint() {
  const [creating, setCreating] = useState(false)
  return (
    <div className="banner">
      <Flag size={16} />
      <span>Every task belongs to a sprint. Create a sprint to add tasks.</span>
      <button className="btn small" onClick={() => setCreating(true)}>
        Create sprint
      </button>
      {creating && <SprintForm onClose={() => setCreating(false)} />}
    </div>
  )
}

export function CloseSprint({ sprint, onClose }) {
  const { state, closeSprint } = useApp()
  const { next, moved, completed, stopped } = closePlan(state, sprint.id)
  const stats = sprintStats(state, sprint.id)
  const early = daysBetween(today(), sprint.end)
  const unchecked = sprintChecklist(state, sprint).filter((c) => !c.done)
  const list = (tasks) => (
    <ul className="close-list">
      {tasks.map((t) => (
        <li key={t.id}>
          <span className="grow">{t.title}</span>
          <span className="muted">{labelOf(TASK_STATUSES, t.status)}</span>
        </li>
      ))}
    </ul>
  )

  return (
    <Modal title={`Close ${sprint.name}?`} onClose={onClose}>
      <p>
        {stats.done} of {stats.total} task(s) are done.
        {early > 0 && ` This sprint still has ${early} day(s) left.`}
      </p>
      {!!completed.length && (
        <>
          <h3>{completed.length} unfinished task(s) will be marked done in this sprint</h3>
          {list(completed)}
        </>
      )}
      {!!moved.length && (
        <>
          <h3>
            {moved.length} repeating task(s) will continue in {next.name}
          </h3>
          {list(moved)}
        </>
      )}
      {!!stopped.length && (
        <div className="banner">
          <AlertTriangle size={16} />
          <span>
            {stopped.length} repeating task(s) will stop repeating. To keep them, create the next sprint before closing
            this one.
          </span>
        </div>
      )}
      {!!unchecked.length && (
        <>
          <h3 className="late">{unchecked.length} checklist item(s) are not checked</h3>
          <ul className="close-list">
            {unchecked.map((c) => (
              <li key={c.id}>{c.text}</li>
            ))}
          </ul>
        </>
      )}
      <p className="muted">A closed sprint cannot be reopened, and its tasks and checklist cannot be changed.</p>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn"
          onClick={() => {
            closeSprint(sprint.id)
            onClose()
          }}
        >
          Close sprint
        </button>
      </div>
    </Modal>
  )
}

export function CurrentSprint() {
  const { state, startSprint } = useApp()
  const [dialog, setDialog] = useState('')
  const sprint = activeSprint(state)
  const planned = state.sprints.filter((s) => s.status === 'planned').sort((a, b) => a.start.localeCompare(b.start))[0]
  const stats = sprint && sprintStats(state, sprint.id)

  return (
    <Card className="sprint-card">
      {sprint ? (
        <>
          <div className="between wrap">
            <button className="sprint-name" onClick={() => go(`sprints/${sprint.id}`)}>
              <Flag size={16} />
              <strong>{sprint.name}</strong>
              <SprintBadge status="active" />
            </button>
            <button className="btn small" onClick={() => setDialog('close')}>
              Close sprint
            </button>
          </div>
          <div className="muted">{sprintDates(sprint)}</div>
          {sprint.goal && <p>{sprint.goal}</p>}
          <Progress value={stats.pct} />
          <div className="between muted">
            <span className={sprint.end < today() ? 'late' : ''}>{countdown(sprint.end)}</span>
            <span>
              {stats.done}/{stats.total} tasks done
            </span>
          </div>
          <details className="sprint-checks">
            <summary>
              Sprint checklist ({sprintChecklist(state, sprint).filter((c) => c.done).length}/
              {sprintChecklist(state, sprint).length})
            </summary>
            <SprintChecklist sprint={sprint} />
          </details>
          {dialog === 'close' && <CloseSprint sprint={sprint} onClose={() => setDialog('')} />}
        </>
      ) : (
        <div className="between wrap">
          <span>
            <strong>No active sprint.</strong>{' '}
            {planned ? `${planned.name} is planned.` : 'Create one to start working.'}
          </span>
          <span className="actions">
            {planned && (
              <button className="btn small" onClick={() => startSprint(planned.id)}>
                Start {planned.name}
              </button>
            )}
            <button className="btn small ghost" onClick={() => setDialog('new')}>
              New sprint
            </button>
          </span>
          {dialog === 'new' && <SprintForm onClose={() => setDialog('')} />}
        </div>
      )}
    </Card>
  )
}
