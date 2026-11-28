// Sprint rules: one active sprint at a time, and a closed sprint is a fixed record.
import { addDays, parseISO, today } from './date.js'
import { TASK_STATUSES, defaultSprint, labelOf, newSprint } from './model.js'

export const findSprint = (state, id) => state.sprints.find((s) => s.id === id)
export const activeSprint = (state) => state.sprints.find((s) => s.status === 'active')

const byStart = (a, b) => a.start.localeCompare(b.start) || a.createdAt.localeCompare(b.createdAt)

/** Active first, then planned by start date. */
export const openSprints = (state) =>
  state.sprints
    .filter((s) => s.status !== 'closed')
    .sort((a, b) => (b.status === 'active') - (a.status === 'active') || byStart(a, b))

export const closedSprints = (state) =>
  state.sprints.filter((s) => s.status === 'closed').sort((a, b) => b.closedAt.localeCompare(a.closedAt))

export const isOpenSprint = (state, id) => {
  const sprint = findSprint(state, id)
  return !!sprint && sprint.status !== 'closed'
}

/** Tasks of a closed sprint cannot be changed. */
export const isLocked = (state, task) => findSprint(state, task.sprintId)?.status === 'closed'

/** Common items first, then the sprint's own. A closed sprint keeps the list it had. */
export function sprintChecklist(state, sprint) {
  if (sprint.status === 'closed') return sprint.checklist
  return [
    ...state.commonChecks.map((c) => ({ ...c, done: sprint.ticked.includes(c.id), common: true })),
    ...sprint.checklist.map((c) => ({ ...c, common: false })),
  ]
}

const onOpenSprint = (state, id, change) => ({
  ...state,
  sprints: state.sprints.map((s) => (s.id === id && s.status !== 'closed' ? { ...s, ...change(s) } : s)),
})

export function addCheck(state, sprintId, item, everySprint) {
  if (!isOpenSprint(state, sprintId)) return state
  if (everySprint) return { ...state, commonChecks: [...state.commonChecks, item] }
  return onOpenSprint(state, sprintId, (s) => ({ checklist: [...s.checklist, { ...item, done: false, common: false }] }))
}

/** Tick an item, or change the text of the sprint's own item. */
export function changeCheck(state, sprintId, itemId, fields) {
  const common = state.commonChecks.some((c) => c.id === itemId)
  return onOpenSprint(state, sprintId, (s) => {
    if (!common) return { checklist: s.checklist.map((c) => (c.id === itemId ? { ...c, ...fields } : c)) }
    const others = s.ticked.filter((x) => x !== itemId)
    return { ticked: fields.done ? [...others, itemId] : others }
  })
}

export const removeCheck = (state, sprintId, itemId) =>
  onOpenSprint(state, sprintId, (s) => ({ checklist: s.checklist.filter((c) => c.id !== itemId) }))

/** Name and dates suggested for the next sprint: two weeks, following the last open one. */
export function suggestSprint(state, now = today()) {
  const numbers = state.sprints.map((s) => Number(/(\d+)\s*$/.exec(s.name)?.[1] ?? 0))
  const lastEnd = openSprints(state)
    .map((s) => s.end)
    .sort()
    .pop()
  const start = lastEnd && lastEnd >= now ? addDays(lastEnd, 1) : now
  return {
    name: `Sprint ${Math.max(state.sprints.length, ...numbers) + 1}`,
    goal: '',
    start,
    end: addDays(start, 13),
  }
}

export const sprintDates = (sprint) => {
  const short = (iso) => parseISO(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return `${short(sprint.start)} to ${short(sprint.end)}`
}

export function sprintStats(state, id) {
  const tasks = state.tasks.filter((t) => t.sprintId === id)
  const done = tasks.filter((t) => t.status === 'done')
  const auto = done.filter((t) => t.autoCompleted).length
  return {
    tasks,
    total: tasks.length,
    done: done.length,
    finished: done.length - auto, // completed by hand during the sprint
    auto, // marked done when the sprint was closed
    pct: tasks.length ? Math.round((done.length / tasks.length) * 100) : 0,
  }
}

export function startSprint(state, id) {
  if (activeSprint(state) || findSprint(state, id)?.status !== 'planned') return state
  return { ...state, sprints: state.sprints.map((s) => (s.id === id ? { ...s, status: 'active' } : s)) }
}

/**
 * What closing a sprint will do. Unfinished tasks are marked done and stay in the sprint.
 * Repeating tasks continue in the next open sprint; without one, their series ends.
 */
export function closePlan(state, id) {
  const open = state.tasks.filter((t) => t.sprintId === id && t.status !== 'done')
  const next = defaultSprint(state.sprints.filter((s) => s.id !== id))
  const moved = next ? open.filter((t) => t.repeat !== 'none') : []
  const completed = open.filter((t) => !moved.includes(t))
  return { next, moved, completed, stopped: completed.filter((t) => t.repeat !== 'none') }
}

export function closeSprint(state, id, now = new Date()) {
  if (findSprint(state, id)?.status !== 'active') return state
  const { next, moved, completed } = closePlan(state, id)
  const stamp = now.toISOString()
  return {
    ...state,
    sprints: state.sprints.map((s) =>
      s.id === id
        ? // The checklist is copied as it stands, so later changes to common items leave it alone.
          { ...s, status: 'closed', closedAt: stamp, checklist: sprintChecklist(state, s), ticked: [] }
        : s
    ),
    tasks: state.tasks.map((t) => {
      if (moved.includes(t)) return { ...t, sprintId: next.id }
      if (completed.includes(t)) {
        return { ...t, status: 'done', completedAt: stamp, autoCompleted: true, repeat: 'none' }
      }
      return t
    }),
  }
}

export function createSprint(state, fields, start) {
  const sprint = newSprint(fields)
  const next = { ...state, sprints: [...state.sprints, sprint] }
  return { sprint, state: start ? startSprint(next, sprint.id) : next }
}

export function sprintReport(state, sprint) {
  const stats = sprintStats(state, sprint.id)
  const line = (t) => `- ${t.title}${t.assignee ? ` (${t.assignee})` : ''}`
  const part = (title, tasks, text = line) => (tasks.length ? `## ${title}\n${tasks.map(text).join('\n')}` : '')
  const checks = sprintChecklist(state, sprint)
  return (
    [
      `# ${sprint.name}`,
      `${sprintDates(sprint)}  \n${stats.done}/${stats.total} tasks done`,
      sprint.goal.trim() && `## Goal\n${sprint.goal.trim()}`,
      part('Checklist', checks, (c) => `- [${c.done ? 'x' : ' '}] ${c.text}`),
      part('Completed', stats.tasks.filter((t) => t.status === 'done' && !t.autoCompleted)),
      part('Marked done at sprint close', stats.tasks.filter((t) => t.autoCompleted)),
      part('Open', stats.tasks.filter((t) => t.status !== 'done'), (t) => `${line(t)}: ${labelOf(TASK_STATUSES, t.status)}`),
    ]
      .filter(Boolean)
      .join('\n\n') + '\n'
  )
}
