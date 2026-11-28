import { useState } from 'react'
import { Columns3, Download, List, ListTodo, Plus } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { addDays, today } from '../lib/date.js'
import { PRIORITIES, TASK_STATUSES, newTask, sorters, tasksCSV } from '../lib/model.js'
import { download } from '../lib/browser.js'
import { Card, Empty, Options, PageHeader } from '../components/ui.jsx'
import { Avatar, QuickAdd, TaskList, TaskMeta, useKeepVisible } from '../components/tasks.jsx'
import { activeSprint, closedSprints, findSprint, isLocked, isOpenSprint, openSprints } from '../lib/sprints.js'

const WHEN = [
  { id: 'open', label: 'Open' },
  { id: 'today', label: 'Due today' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'week', label: 'Next 7 days' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'done', label: 'Done' },
  { id: 'all', label: 'All' },
]

function matchesWhen(t, when, now) {
  const open = t.status !== 'done'
  if (when === 'open') return open
  if (when === 'today') return open && t.due === now
  if (when === 'overdue') return open && !!t.due && t.due < now
  if (when === 'week') return open && !!t.due && t.due >= now && t.due <= addDays(now, 7)
  if (when === 'blocked') return t.status === 'blocked'
  if (when === 'done') return !open
  return true
}

function Board({ tasks, sprintId }) {
  const { state, saveTask, editTask } = useApp()
  const [over, setOver] = useState('')
  const closed = findSprint(state, sprintId)?.status === 'closed'
  const drop = (status) => (e) => {
    e.preventDefault()
    setOver('')
    const task = state.tasks.find((t) => t.id === e.dataTransfer.getData('text/plain'))
    if (task && task.status !== status) saveTask({ ...task, status })
  }
  return (
    <div className="board">
      {TASK_STATUSES.map((s) => {
        const column = tasks.filter((t) => t.status === s.id)
        return (
          <div
            key={s.id}
            className={`column ${over === s.id ? 'over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(s.id)
            }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver('')}
            onDrop={drop(s.id)}
          >
            <div className="column-head">
              <span className={`dot s-${s.id}`} />
              <strong>{s.label}</strong>
              <span className="muted">{column.length}</span>
              {!closed && (
                <button
                  className="icon-btn"
                  aria-label={`Add task to ${s.label}`}
                  onClick={() => editTask(newTask({ status: s.id, sprintId }))}
                >
                  <Plus size={15} />
                </button>
              )}
            </div>
            {column.map((t) => (
              <button
                key={t.id}
                className="board-card"
                draggable={!isLocked(state, t)}
                onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                onClick={() => editTask(t)}
              >
                <span className="task-title">{t.title}</span>
                <TaskMeta task={t} showComments />
                {t.assignee && <Avatar name={t.assignee} />}
              </button>
            ))}
          </div>
        )
      })}
    </div>
  )
}

export default function Tasks({ params }) {
  const { state, setState, editTask } = useApp()
  const byPerson = params[0] === 'assignee'
  const [filters, setFilters] = useState({
    // Links from other screens search every sprint; the Tasks page itself opens on the active one.
    sprint: params.length ? '' : (activeSprint(state)?.id ?? ''),
    text: '',
    when: WHEN.some((w) => w.id === params[0]) ? params[0] : 'open',
    priority: '',
    assignee: byPerson ? decodeURIComponent(params[1] ?? '') : '',
    release: '',
    tag: '',
    sort: 'priority',
  })
  const set = (key) => (e) => setFilters({ ...filters, [key]: e.target.value })
  const view = state.settings.taskView
  const setView = (taskView) => setState((s) => ({ ...s, settings: { ...s.settings, taskView } }))
  const now = today()
  const tags = [...new Set(state.tasks.flatMap((t) => t.tags))].sort()
  const q = filters.text.trim().toLowerCase()
  const inSprint = (t) => !filters.sprint || t.sprintId === filters.sprint
  const openId = isOpenSprint(state, filters.sprint) ? filters.sprint : ''
  const chosen = findSprint(state, filters.sprint)
  const pickSprint = (e) => {
    const sprint = e.target.value
    const closed = findSprint(state, sprint)?.status === 'closed'
    setFilters({ ...filters, sprint, when: closed ? 'all' : filters.when })
  }

  const shown = useKeepVisible(
    state.tasks,
    (t) =>
      // The board has a column per status, so the status filter applies to the list only.
      (view === 'board' || matchesWhen(t, filters.when, now)) &&
      inSprint(t) &&
      (!q || [t.title, t.notes, t.assignee, ...t.tags].join(' ').toLowerCase().includes(q)) &&
      (!filters.priority || t.priority === filters.priority) &&
      (!filters.assignee || t.assignee === filters.assignee) &&
      (!filters.release || t.releaseId === filters.release) &&
      (!filters.tag || t.tags.includes(filters.tag)),
    JSON.stringify([view, now, { ...filters, sort: '' }])
  ).sort(sorters[filters.sort])

  return (
    <>
      <PageHeader title="Tasks" subtitle={`${chosen?.name ?? 'All sprints'} · ${shown.length} shown`}>
        <select value={filters.sprint} onChange={pickSprint} aria-label="Sprint">
          <option value="">All sprints</option>
          {[...openSprints(state), ...closedSprints(state)].map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.status})
            </option>
          ))}
        </select>
        <div className="segmented">
          <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
            <List size={15} /> List
          </button>
          <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>
            <Columns3 size={15} /> Board
          </button>
        </div>
        <button className="btn ghost" onClick={() => download(`tasks-${now}.csv`, '﻿' + tasksCSV(state), 'text/csv')}>
          <Download size={15} /> CSV
        </button>
        <button
          className="btn"
          onClick={() => editTask(newTask({ assignee: filters.assignee, releaseId: filters.release, sprintId: openId }))}
        >
          <Plus size={16} /> New task
        </button>
      </PageHeader>

      {chosen?.status === 'closed' ? (
        <p className="muted">{chosen.name} is closed. Its tasks are kept as they were.</p>
      ) : (
        <QuickAdd defaults={{ assignee: filters.assignee, releaseId: filters.release, sprintId: openId }} />
      )}

      {view === 'list' && (
        <div className="chips">
          {WHEN.map((w) => (
            <button key={w.id} className={filters.when === w.id ? 'chip on' : 'chip'} onClick={() => setFilters({ ...filters, when: w.id })}>
              {w.label}
              <span>{state.tasks.filter((t) => inSprint(t) && matchesWhen(t, w.id, now)).length}</span>
            </button>
          ))}
        </div>
      )}

      <div className="filters">
        <input value={filters.text} onChange={set('text')} placeholder="Filter by text…" aria-label="Filter by text" />
        <select value={filters.priority} onChange={set('priority')} aria-label="Priority">
          <option value="">All priorities</option>
          <Options list={PRIORITIES} />
        </select>
        <select value={filters.assignee} onChange={set('assignee')} aria-label="Assignee">
          <option value="">Everyone</option>
          {state.members.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select value={filters.release} onChange={set('release')} aria-label="Release">
          <option value="">All releases</option>
          {state.releases.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <select value={filters.tag} onChange={set('tag')} aria-label="Tag">
          <option value="">All tags</option>
          {tags.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select value={filters.sort} onChange={set('sort')} aria-label="Sort by">
          <option value="priority">Sort: priority</option>
          <option value="due">Sort: due date</option>
          <option value="newest">Sort: newest</option>
          <option value="title">Sort: title</option>
        </select>
      </div>

      {view === 'board' ? (
        <Board tasks={shown} sprintId={openId || filters.sprint} />
      ) : (
        <Card>
          {shown.length ? (
            <TaskList tasks={shown} />
          ) : (
            <Empty icon={ListTodo} title="No tasks match">
              Change the filters or add a task.
            </Empty>
          )}
        </Card>
      )}
    </>
  )
}
