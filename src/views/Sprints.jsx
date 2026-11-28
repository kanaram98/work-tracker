import { useState } from 'react'
import { AlertTriangle, ArrowLeft, Copy, Download, Flag, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { countdown, today } from '../lib/date.js'
import { TASK_STATUSES, newTask, sorters } from '../lib/model.js'
import {
  activeSprint,
  closedSprints,
  findSprint,
  openSprints,
  sprintDates,
  sprintReport,
  sprintStats,
} from '../lib/sprints.js'
import { copyText, download, go } from '../lib/browser.js'
import { Card, Empty, PageHeader, Progress } from '../components/ui.jsx'
import { QuickAdd, TaskList } from '../components/tasks.jsx'
import { CloseSprint, SprintBadge, SprintForm } from '../components/sprints.jsx'
import { SprintChecklist } from '../components/checklist.jsx'

function SprintCard({ sprint }) {
  const { state } = useApp()
  const stats = sprintStats(state, sprint.id)
  return (
    <button className="card release-card" onClick={() => go(`sprints/${sprint.id}`)}>
      <span className="between">
        <strong>{sprint.name}</strong>
        <SprintBadge status={sprint.status} />
      </span>
      <span className="muted">{sprintDates(sprint)}</span>
      <Progress value={stats.pct} />
      <span className="between muted">
        <span>
          {stats.done}/{stats.total} tasks done
        </span>
        <span>
          {sprint.status === 'closed'
            ? stats.auto
              ? `${stats.auto} marked done at close`
              : 'All finished in sprint'
            : countdown(sprint.end)}
        </span>
      </span>
    </button>
  )
}

function SprintList() {
  const { state } = useApp()
  const [creating, setCreating] = useState(false)
  const open = openSprints(state)
  const closed = closedSprints(state)
  return (
    <>
      <PageHeader title="Sprints" subtitle="Plan work in time boxes and keep a record of each one">
        <button className="btn" onClick={() => setCreating(true)}>
          <Plus size={16} /> New sprint
        </button>
      </PageHeader>
      <h3>Active and planned</h3>
      {open.length ? (
        <div className="release-grid">
          {open.map((s) => (
            <SprintCard key={s.id} sprint={s} />
          ))}
        </div>
      ) : (
        <Card>
          <Empty icon={Flag} title="No open sprint">
            Create a sprint with a start and end date, then add tasks to it.
          </Empty>
        </Card>
      )}
      {!!closed.length && (
        <>
          <h3 className="section-title">Closed</h3>
          <div className="release-grid">
            {closed.map((s) => (
              <SprintCard key={s.id} sprint={s} />
            ))}
          </div>
        </>
      )}
      {creating && <SprintForm onClose={() => setCreating(false)} />}
    </>
  )
}

function SprintDetail({ id }) {
  const { state, startSprint, remove, toast, editTask } = useApp()
  const [dialog, setDialog] = useState('')
  const sprint = findSprint(state, id)

  if (!sprint) {
    return (
      <Card>
        <Empty title="Sprint not found">
          <button className="btn" onClick={() => go('sprints')}>
            Back to sprints
          </button>
        </Empty>
      </Card>
    )
  }

  const closed = sprint.status === 'closed'
  const stats = sprintStats(state, id)
  const running = activeSprint(state)
  const report = () => sprintReport(state, sprint)

  return (
    <>
      <button className="link back" onClick={() => go('sprints')}>
        <ArrowLeft size={15} /> All sprints
      </button>
      <PageHeader title={sprint.name} subtitle={sprintDates(sprint)}>
        <SprintBadge status={sprint.status} />
        {sprint.status === 'planned' && (
          <button
            className="btn"
            onClick={() => startSprint(id)}
            disabled={!!running}
            title={running ? `Close ${running.name} first` : undefined}
          >
            <Play size={15} /> Start sprint
          </button>
        )}
        {sprint.status === 'active' && (
          <button className="btn" onClick={() => setDialog('close')}>
            Close sprint
          </button>
        )}
        {!closed && (
          <button className="btn ghost" onClick={() => setDialog('edit')}>
            <Pencil size={15} /> Edit
          </button>
        )}
        <button
          className="btn ghost"
          onClick={async () => toast((await copyText(report())) ? 'Sprint report copied' : 'Could not copy. Use Download instead.')}
        >
          <Copy size={15} /> Copy report
        </button>
        <button
          className="btn ghost"
          onClick={() => download(`${sprint.name.replace(/[^\w.-]+/g, '-') || 'sprint'}.md`, report(), 'text/markdown')}
        >
          <Download size={15} /> Download
        </button>
        {!closed && !stats.total && (
          <button
            className="btn ghost danger-text"
            onClick={() => {
              remove('sprints', id, 'Sprint')
              go('sprints')
            }}
          >
            <Trash2 size={15} /> Delete
          </button>
        )}
      </PageHeader>

      {sprint.status === 'planned' && running && (
        <p className="muted">
          This sprint can start after {running.name} is closed.
        </p>
      )}
      {!closed && sprint.end < today() && (
        <div className="banner">
          <AlertTriangle size={16} />
          <span>The end date has passed.</span>
        </div>
      )}

      <Card>
        {sprint.goal && <p>{sprint.goal}</p>}
        <div className="between">
          <strong>{stats.pct}% done</strong>
          <span className="muted">
            {closed
              ? `Closed ${new Date(sprint.closedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
              : countdown(sprint.end)}
          </span>
        </div>
        <Progress value={stats.pct} />
        <div className="meta">
          {closed ? (
            <>
              <span>{stats.total} tasks</span>
              <span>{stats.finished} finished during the sprint</span>
              <span>{stats.auto} marked done at close</span>
            </>
          ) : (
            TASK_STATUSES.map((s) => (
              <span key={s.id}>
                {s.label}: {stats.tasks.filter((t) => t.status === s.id).length}
              </span>
            ))
          )}
        </div>
      </Card>

      <Card title="Sprint checklist">
        <SprintChecklist sprint={sprint} />
      </Card>

      <Card
        title="Tasks"
        action={
          !closed && (
            <button className="link" onClick={() => editTask(newTask({ sprintId: id }))}>
              Add with details
            </button>
          )
        }
      >
        {!closed && <QuickAdd key={id} defaults={{ sprintId: id }} placeholder={`Add a task to ${sprint.name}`} />}
        {stats.total ? (
          <TaskList tasks={[...stats.tasks].sort(sorters.priority)} />
        ) : (
          <Empty title="No tasks in this sprint" />
        )}
      </Card>

      {dialog === 'edit' && <SprintForm sprint={sprint} onClose={() => setDialog('')} />}
      {dialog === 'close' && <CloseSprint sprint={sprint} onClose={() => setDialog('')} />}
    </>
  )
}

export default function Sprints({ id }) {
  return id ? <SprintDetail key={id} id={id} /> : <SprintList />
}
