// Comments are the daily work log of a task. Each one belongs to the local date it was written on.
import { parseISO, toISO } from './date.js'
import { TASK_STATUSES, labelOf, uid } from './model.js'
import { isLocked } from './sprints.js'

/** Apply a change to one task's comments, unless its sprint is closed. */
function onTask(state, taskId, change) {
  const task = state.tasks.find((t) => t.id === taskId)
  if (!task || isLocked(state, task)) return state
  return {
    ...state,
    tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, comments: change(t.comments) } : t)),
  }
}

export function addComment(state, taskId, text, now = new Date(), id = uid()) {
  if (!text.trim()) return state
  const comment = { id, text: text.trim(), at: now.toISOString(), date: toISO(now), editedAt: '' }
  return onTask(state, taskId, (list) => [...list, comment])
}

export function editComment(state, taskId, commentId, text, now = new Date()) {
  if (!text.trim()) return state
  return onTask(state, taskId, (list) =>
    // The date stays: it records the day the work was done.
    list.map((c) => (c.id === commentId ? { ...c, text: text.trim(), editedAt: now.toISOString() } : c))
  )
}

export const removeComment = (state, taskId, commentId) =>
  onTask(state, taskId, (list) => list.filter((c) => c.id !== commentId))

/** Put a deleted comment back where it was. */
export const restoreComment = (state, taskId, comment, index) =>
  onTask(state, taskId, (list) =>
    list.some((c) => c.id === comment.id) ? list : [...list.slice(0, index), comment, ...list.slice(index)]
  )

/** Everything written on one day, grouped by task, in the order the work started. */
export function dayLog(state, date) {
  return state.tasks
    .map((task) => ({
      task,
      comments: task.comments.filter((c) => c.date === date).sort((a, b) => a.at.localeCompare(b.at)),
    }))
    .filter((entry) => entry.comments.length)
    .sort((a, b) => a.comments[0].at.localeCompare(b.comments[0].at))
}

export function commentCounts(state) {
  const counts = {}
  for (const task of state.tasks) {
    for (const c of task.comments) counts[c.date] = (counts[c.date] ?? 0) + 1
  }
  return counts
}

export const completedOn = (state, date) =>
  state.tasks.filter((t) => t.completedAt && toISO(new Date(t.completedAt)) === date)

export const commentTime = (c) =>
  new Date(c.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

export function dayLogText(state, date) {
  const title = parseISO(date).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const blocks = dayLog(state, date).map(
    ({ task, comments }) =>
      `${task.title} (${labelOf(TASK_STATUSES, task.status)})\n` +
      comments.map((c) => `- ${commentTime(c)} ${c.text.replace(/\n/g, '\n  ')}`).join('\n')
  )
  const done = completedOn(state, date).map((t) => `- ${t.title}${t.autoCompleted ? ' (closed with sprint)' : ''}`)
  if (done.length) blocks.push(`Completed\n${done.join('\n')}`)
  return [`Work log: ${title}`, ...blocks].join('\n\n') + '\n'
}
