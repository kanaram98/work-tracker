import { useRef, useState } from 'react'
import { Bell, Flag, ListChecks, Lock, MessageSquare, Plus, Repeat, Rocket, Trash2, X } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { fmtDate, fmtStamp, today } from '../lib/date.js'
import { PRIORITIES, REPEATS, TASK_STATUSES, defaultSprint, labelOf, newTask, parseQuickAdd, uid } from '../lib/model.js'
import { findSprint, isLocked, isOpenSprint, openSprints } from '../lib/sprints.js'
import { Badge, Field, Modal, Options } from './ui.jsx'
import { NeedSprint } from './sprints.jsx'
import { Comments } from './comments.jsx'
import { addComment } from '../lib/comments.js'

export const Avatar = ({ name }) => (
  <span className="avatar" title={name}>
    {name.slice(0, 2).toUpperCase()}
  </span>
)

export function TaskMeta({ task, showComments }) {
  const { state } = useApp()
  const release = state.releases.find((r) => r.id === task.releaseId)
  const late = task.status !== 'done' && task.due && task.due < today()
  const subDone = task.subtasks.filter((s) => s.done).length
  const sprint = findSprint(state, task.sprintId)
  return (
    <span className="meta">
      <Badge tone={`p-${task.priority}`}>{labelOf(PRIORITIES, task.priority)}</Badge>
      {task.due && <span className={late ? 'late' : ''}>{fmtDate(task.due)}</span>}
      {task.repeat !== 'none' && <Repeat size={13} aria-label="Repeats" />}
      {task.remindAt && task.status !== 'done' && (
        <span className="inline">
          <Bell size={13} /> {fmtStamp(task.remindAt)}
        </span>
      )}
      {showComments && !!task.comments.length && (
        <span className="inline">
          <MessageSquare size={13} /> {task.comments.length}
        </span>
      )}
      {!!task.subtasks.length && (
        <span className="inline">
          <ListChecks size={13} /> {subDone}/{task.subtasks.length}
        </span>
      )}
      {/* The active sprint is the normal case, so only other sprints are named. */}
      {sprint && sprint.status !== 'active' && (
        <span className="inline">
          <Flag size={13} /> {sprint.name}
        </span>
      )}
      {task.autoCompleted && <Badge>Closed with sprint</Badge>}
      {release && (
        <span className="inline">
          <Rocket size={13} /> {release.name}
        </span>
      )}
      {task.tags.map((t) => (
        <span className="tag" key={t}>
          #{t}
        </span>
      ))}
    </span>
  )
}

export function StatusSelect({ task }) {
  const { state, saveTask } = useApp()
  const locked = isLocked(state, task)
  return (
    <select
      disabled={locked}
      title={locked ? 'The sprint is closed' : undefined}
      className={`status-select s-${task.status}`}
      value={task.status}
      onChange={(e) => saveTask({ ...task, status: e.target.value })}
      aria-label={`Status of ${task.title}`}
    >
      <Options list={TASK_STATUSES} />
    </select>
  )
}

export function TaskRow({ task }) {
  const { editTask } = useApp()
  const [open, setOpen] = useState(false)
  const count = task.comments.length
  return (
    <li className={task.status === 'done' ? 'task done' : 'task'}>
      <div className="task-row">
        <button className="task-body" onClick={() => editTask(task)}>
          <span className="task-title">{task.title}</span>
          <TaskMeta task={task} />
        </button>
        <button
          className={open ? 'icon-btn comment-toggle on' : 'icon-btn comment-toggle'}
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={`Comments on ${task.title}: ${count}`}
          title="Comments"
        >
          <MessageSquare size={16} />
          {!!count && <span>{count}</span>}
        </button>
        <StatusSelect task={task} />
        {task.assignee ? <Avatar name={task.assignee} /> : <span className="avatar blank" />}
      </div>
      {open && <Comments taskId={task.id} autoFocus />}
    </li>
  )
}

/**
 * Tasks that match, plus any that matched earlier on this screen, so that a row
 * does not vanish the moment its status changes. A new `viewKey` starts afresh.
 */
export function useKeepVisible(tasks, matches, viewKey) {
  const seen = useRef({ key: viewKey, ids: new Set() })
  if (seen.current.key !== viewKey) seen.current = { key: viewKey, ids: new Set() }
  return tasks.filter((t) => {
    if (matches(t)) seen.current.ids.add(t.id)
    return seen.current.ids.has(t.id)
  })
}

export const TaskList = ({ tasks }) => (
  <ul className="task-list">
    {tasks.map((t) => (
      <TaskRow key={t.id} task={t} />
    ))}
  </ul>
)

export function QuickAdd({ defaults = {}, placeholder }) {
  const { state, saveTask } = useApp()
  const [text, setText] = useState('')
  const add = (e) => {
    e.preventDefault()
    const parsed = parseQuickAdd(text, state.members)
    if (!parsed.title) return
    const sprintId = isOpenSprint(state, defaults.sprintId) ? defaults.sprintId : ''
    if (saveTask(newTask({ ...defaults, ...parsed, sprintId }))) setText('')
  }
  if (!openSprints(state).length) return <NeedSprint />
  return (
    <form className="quick-add" onSubmit={add}>
      <Plus size={18} />
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder ?? 'Add a task:  Fix login !high @name #tag due:fri remind:4pm'}
        aria-label="Quick add task"
      />
      <button className="btn" disabled={!text.trim()}>
        Add
      </button>
    </form>
  )
}

export function TaskModal() {
  const { state, editing, editTask } = useApp()
  if (!editing) return null
  const exists = state.tasks.some((t) => t.id === editing.id)
  if (!exists && !openSprints(state).length) {
    return (
      <Modal title="New task" onClose={() => editTask(null)}>
        <NeedSprint />
      </Modal>
    )
  }
  return <TaskForm key={editing.id} initial={editing} />
}

function TaskForm({ initial }) {
  const { state, saveTask, editTask, remove } = useApp()
  const [task, setTask] = useState(() =>
    initial.sprintId ? initial : { ...initial, sprintId: defaultSprint(state.sprints)?.id ?? '' }
  )
  const [tags, setTags] = useState(initial.tags.join(', '))
  const [sub, setSub] = useState('')
  const [comment, setComment] = useState('')
  const { setState } = useApp()
  const exists = state.tasks.some((t) => t.id === initial.id)
  const locked = exists && isLocked(state, initial)
  const sprints = locked ? [findSprint(state, initial.sprintId)] : openSprints(state)
  const set = (key) => (e) => setTask({ ...task, [key]: e.target.value })
  const setSubs = (subtasks) => setTask({ ...task, subtasks })
  const addSub = () => {
    if (!sub.trim()) return
    setSubs([...task.subtasks, { id: uid(), text: sub.trim(), done: false }])
    setSub('')
  }
  const close = () => editTask(null)
  const submit = (e) => {
    e.preventDefault()
    if (!task.title.trim()) return
    const pending = sub.trim() ? [{ id: uid(), text: sub.trim(), done: false }] : []
    const saved = saveTask({
      ...task,
      title: task.title.trim(),
      assignee: task.assignee.trim(),
      subtasks: [...task.subtasks, ...pending],
      tags: [...new Set(tags.split(/[,\s]+/).map((t) => t.replace(/^#/, '')).filter(Boolean))],
      repeatDay: task.due === initial.due ? task.repeatDay : 0,
    })
    if (!saved) return
    // A comment typed but not yet posted is kept too.
    if (comment.trim()) setState((s) => addComment(s, task.id, comment))
    close()
  }

  return (
    <Modal title={locked ? 'Task (closed sprint)' : exists ? 'Edit task' : 'New task'} onClose={close}>
      <form onSubmit={submit}>
        {locked && (
          <div className="banner">
            <Lock size={16} />
            <span>This task is part of the record of a closed sprint. It cannot be changed.</span>
          </div>
        )}
        <fieldset className="grid-form" disabled={locked}>
          <Field label="Title" wide>
            <input value={task.title} onChange={set('title')} autoFocus required />
          </Field>
          <Field label="Sprint" wide>
            <select value={task.sprintId} onChange={set('sprintId')} required>
              {sprints.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.status})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select value={task.status} onChange={set('status')}>
              <Options list={TASK_STATUSES} />
            </select>
          </Field>
          <Field label="Priority">
            <select value={task.priority} onChange={set('priority')}>
              <Options list={PRIORITIES} />
            </select>
          </Field>
          <Field label="Due date">
            <input type="date" value={task.due} onChange={set('due')} />
          </Field>
          <Field label="Repeat">
            <select value={task.repeat} onChange={set('repeat')}>
              <Options list={REPEATS} />
            </select>
          </Field>
          <Field label="Remind me">
            <input type="datetime-local" value={task.remindAt} onChange={set('remindAt')} />
          </Field>
          <Field label="Assignee">
            <input value={task.assignee} onChange={set('assignee')} list="members" placeholder="Name" />
          </Field>
          <Field label="Release">
            <select value={task.releaseId} onChange={set('releaseId')}>
              <option value="">None</option>
              {state.releases.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tags (comma separated)" wide>
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="bug, review" />
          </Field>
          <Field label="Notes" wide>
            <textarea rows={3} value={task.notes} onChange={set('notes')} />
          </Field>
          <div className="field wide">
            <span>Task checklist</span>
            {task.subtasks.map((s) => (
              <div className="subtask" key={s.id}>
                <input
                  type="checkbox"
                  checked={s.done}
                  aria-label={s.text}
                  onChange={() => setSubs(task.subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
                />
                <input
                  value={s.text}
                  aria-label="Task check"
                  onChange={(e) =>
                    setSubs(task.subtasks.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)))
                  }
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Remove check"
                  onClick={() => setSubs(task.subtasks.filter((x) => x.id !== s.id))}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
            <div className="subtask">
              <input
                value={sub}
                onChange={(e) => setSub(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addSub()
                  }
                }}
                placeholder="Add a check for this task, e.g. Check UI, and press Enter"
              />
            </div>
          </div>
        </fieldset>
        {exists && (
          <div className="field">
            <span>Comments</span>
            <Comments taskId={task.id} draft={comment} setDraft={setComment} />
          </div>
        )}
        <datalist id="members">
          {state.members.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <div className="modal-foot">
          {exists && !locked && (
            <button
              type="button"
              className="btn ghost danger-text push-left"
              onClick={() => {
                remove('tasks', task.id, 'Task')
                close()
              }}
            >
              <Trash2 size={15} /> Delete
            </button>
          )}
          <button type="button" className="btn ghost" onClick={close}>
            {locked ? 'Close' : 'Cancel'}
          </button>
          {!locked && <button className="btn">Save task</button>}
        </div>
      </form>
    </Modal>
  )
}
