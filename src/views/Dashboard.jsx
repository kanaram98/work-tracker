import { AlertTriangle, CalendarClock, CheckCircle2, ListTodo, OctagonAlert, Rocket, Sparkles } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { addDays, countdown, parseISO, toISO, today } from '../lib/date.js'
import { RELEASE_STATUSES, isClosed, labelOf, progressOf, sampleData, sorters } from '../lib/model.js'
import { go } from '../lib/browser.js'
import { Badge, Card, Empty, PageHeader, Progress } from '../components/ui.jsx'
import { Avatar, QuickAdd, TaskList, useKeepVisible } from '../components/tasks.jsx'
import { AlertList } from '../components/alerts.jsx'
import { CurrentSprint } from '../components/sprints.jsx'
import { activeSprint, isLocked } from '../lib/sprints.js'

function Stat({ icon: Icon, label, value, tone, onClick }) {
  return (
    <button className={`stat ${value ? tone : ''}`} onClick={onClick}>
      <Icon size={20} />
      <strong>{value}</strong>
      <span>{label}</span>
    </button>
  )
}

export default function Dashboard({ alerts }) {
  const { state, setState } = useApp()
  const now = today()
  const open = state.tasks.filter((t) => t.status !== 'done')
  const overdue = open.filter((t) => t.due && t.due < now)
  const dueToday = open.filter((t) => t.due === now)
  const blocked = open.filter((t) => t.status === 'blocked')
  const weekAgo = addDays(now, -6)
  const doneWeek = state.tasks.filter((t) => t.completedAt && toISO(new Date(t.completedAt)) >= weekAgo)
  const sprint = activeSprint(state)
  const wholeSprint = state.settings.dashboardList === 'sprint'
  const focus = useKeepVisible(
    state.tasks,
    (t) =>
      !isLocked(state, t) &&
      (wholeSprint
        ? t.sprintId === sprint?.id
        : t.comments.some((c) => c.date === now) ||
          (t.status === 'done'
            ? !!t.completedAt && toISO(new Date(t.completedAt)) === now
            : t.status === 'progress' || t.status === 'blocked' || (!!t.due && t.due <= now))),
    // Starting afresh when a sprint closes removes its tasks from the list.
    `${now}:${wholeSprint}:${state.sprints.filter((s) => s.status === 'closed').length}`
  ).sort(sorters.priority)
  const showList = (dashboardList) => setState((s) => ({ ...s, settings: { ...s.settings, dashboardList } }))
  const releases = state.releases
    .filter((r) => !isClosed(r))
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
  const people = state.members
    .map((name) => {
      const mine = open.filter((t) => t.assignee === name)
      return { name, open: mine.length, late: mine.filter((t) => t.due && t.due < now).length, blocked: mine.filter((t) => t.status === 'blocked').length }
    })
    .sort((a, b) => b.open - a.open)

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const empty = !state.sprints.length && !state.tasks.length && !state.releases.length && !state.notes.length && !state.reminders.length
  const hasData = !empty
  const backupDue =
    hasData && state.tasks.length + state.releases.length > 4 &&
    (!state.lastBackupAt || toISO(new Date(state.lastBackupAt)) < addDays(now, -7))
  const dateLine = parseISO(now).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <>
      <PageHeader title={`${greeting}${state.settings.name ? `, ${state.settings.name}` : ''}`} subtitle={dateLine} />

      {backupDue && (
        <div className="banner">
          <AlertTriangle size={16} />
          <span>Your data is stored only in this browser and has no recent backup.</span>
          <button className="btn small" onClick={() => go('settings')}>
            Back up
          </button>
        </div>
      )}

      {empty && (
        <Card>
          <Empty icon={Sparkles} title="Welcome to Daily Work">
            Add your first task below, create a release, or look around with sample data.
            <div className="center">
              <button
                className="btn"
                onClick={() => setState((s) => ({ ...sampleData(), settings: s.settings }))}
              >
                Load sample data
              </button>
            </div>
          </Empty>
        </Card>
      )}

      {!!alerts.length && (
        <Card
          title="Reminders"
          className="due-card"
          action={
            <button className="link" onClick={() => go('reminders')}>
              View all
            </button>
          }
        >
          <AlertList alerts={alerts} />
        </Card>
      )}

      <CurrentSprint />

      <div className="stats">
        <Stat icon={ListTodo} label="Open tasks" value={open.length} tone="blue" onClick={() => go('tasks/open')} />
        <Stat icon={CalendarClock} label="Due today" value={dueToday.length} tone="amber" onClick={() => go('tasks/today')} />
        <Stat icon={AlertTriangle} label="Overdue" value={overdue.length} tone="red" onClick={() => go('tasks/overdue')} />
        <Stat icon={OctagonAlert} label="Blocked" value={blocked.length} tone="red" onClick={() => go('tasks/blocked')} />
        <Stat icon={CheckCircle2} label="Done in 7 days" value={doneWeek.length} tone="green" onClick={() => go('standup')} />
      </div>

      <QuickAdd defaults={{ due: now }} placeholder="Add a task for today:  Review PR !high @name #tag" />

      <div className="columns">
        <div>
          <Card
            title={wholeSprint ? 'Current sprint tasks' : "Today's focus"}
            action={
              <div className="segmented">
                <button className={wholeSprint ? '' : 'on'} onClick={() => showList('focus')}>
                  Today
                </button>
                <button className={wholeSprint ? 'on' : ''} onClick={() => showList('sprint')}>
                  Whole sprint
                </button>
              </div>
            }
          >
            {focus.length ? (
              <TaskList tasks={focus} />
            ) : (
              <Empty icon={CheckCircle2} title={wholeSprint ? 'No tasks in the active sprint' : 'You are all caught up'} />
            )}
          </Card>
        </div>
        <div>
          <Card
            title="Upcoming releases"
            action={
              <button className="link" onClick={() => go('releases')}>
                View all
              </button>
            }
          >
            {releases.slice(0, 4).map((r) => {
              const p = progressOf(r.checklist)
              return (
                <button className="mini-release" key={r.id} onClick={() => go(`releases/${r.id}`)}>
                  <span className="between">
                    <strong>{r.name}</strong>
                    <Badge tone={`r-${r.status}`}>{labelOf(RELEASE_STATUSES, r.status)}</Badge>
                  </span>
                  <Progress value={p.pct} />
                  <span className="between muted">
                    <span className={r.date && r.date < now ? 'late' : ''}>{countdown(r.date)}</span>
                    <span>
                      {p.done}/{p.total} checks
                    </span>
                  </span>
                </button>
              )
            })}
            {!releases.length && <Empty icon={Rocket} title="No open releases" />}
          </Card>

          {!!people.length && (
            <Card title="Team workload">
              {people.map((p) => (
                <button className="person" key={p.name} onClick={() => go(`tasks/assignee/${encodeURIComponent(p.name)}`)}>
                  <Avatar name={p.name} />
                  <span className="grow">{p.name}</span>
                  {!!p.late && <Badge tone="p-urgent">{p.late} overdue</Badge>}
                  {!!p.blocked && <Badge tone="s-blocked">{p.blocked} blocked</Badge>}
                  <span className="muted">{p.open} open</span>
                </button>
              ))}
            </Card>
          )}

          {!!state.activity.length && (
            <Card title="Recent activity">
              <ul className="activity">
                {state.activity.slice(0, 6).map((a) => (
                  <li key={a.id}>
                    <span>{a.text}</span>
                    <small>
                      {new Date(a.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </small>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  )
}
