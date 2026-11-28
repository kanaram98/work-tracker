import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyState, newSprint, newTask, normalize, upsertTask } from '../src/lib/model.js'
import { closeSprint } from '../src/lib/sprints.js'
import { addComment, commentCounts, dayLog, dayLogText, editComment, removeComment, restoreComment } from '../src/lib/comments.js'

const at = (day, hour) => new Date(2026, 10, day, hour)
const start = () => ({
  ...emptyState(),
  sprints: [newSprint({ id: 'S', name: 'S', status: 'active' })],
  tasks: ['API', 'UI'].map((title) => newTask({ id: title, title, sprintId: 'S' })),
})

test('comments are grouped by day and task, in the order of work', () => {
  let s = start()
  s = addComment(s, 'API', 'started', at(26, 10))
  s = addComment(s, 'UI', 'layout', at(27, 9))
  s = addComment(s, 'API', 'endpoint ready', at(27, 11))
  s = addComment(s, 'UI', 'colours', at(27, 17))
  s = addComment(s, 'UI', '   ', at(27, 18))
  const log = dayLog(s, '2026-11-27')
  assert.deepEqual(log.map((e) => [e.task.title, e.comments.map((c) => c.text)]), [
    ['UI', ['layout', 'colours']],
    ['API', ['endpoint ready']],
  ])
  assert.deepEqual(commentCounts(s), { '2026-11-26': 1, '2026-11-27': 3 })
  assert.equal(dayLog(s, '2026-11-28').length, 0)
  assert.match(dayLogText(s, '2026-11-27'), /UI \(To do\)\n- 09:00 layout\n- 17:00 colours/)
})

test('late evening and early morning stay on their own local day', () => {
  let s = addComment(start(), 'API', 'late', new Date(2026, 10, 27, 23, 59))
  s = addComment(s, 'API', 'early', new Date(2026, 10, 28, 0, 1))
  assert.deepEqual(Object.keys(commentCounts(s)), ['2026-11-27', '2026-11-28'])
})

test('edit keeps the day; delete can be undone', () => {
  let s = addComment(start(), 'API', 'one', at(26, 10), 'c1')
  s = addComment(s, 'API', 'two', at(26, 11), 'c2')
  s = editComment(s, 'API', 'c1', 'one, fixed', at(28, 9))
  const first = s.tasks[0].comments[0]
  assert.equal(first.date, '2026-11-26')
  assert.equal(first.text, 'one, fixed')
  const removed = removeComment(s, 'API', 'c1')
  assert.equal(removed.tasks[0].comments.length, 1)
  assert.deepEqual(restoreComment(removed, 'API', first, 0).tasks[0].comments, s.tasks[0].comments)
  // Two comments written in the same instant keep their order too.
  let same = addComment(start(), 'API', 'a', at(26, 10), 'a')
  same = addComment(same, 'API', 'b', at(26, 10), 'b')
  const back = restoreComment(removeComment(same, 'API', 'a'), 'API', same.tasks[0].comments[0], 0)
  assert.deepEqual(back.tasks[0].comments, same.tasks[0].comments)
})

test('comments of a closed sprint stay readable and cannot change', () => {
  let s = addComment(start(), 'API', 'work', at(26, 10), 'c1')
  s = closeSprint(s, 'S', at(28, 18))
  assert.equal(addComment(s, 'API', 'more'), s)
  assert.equal(editComment(s, 'API', 'c1', 'x'), s)
  assert.equal(removeComment(s, 'API', 'c1'), s)
  assert.equal(dayLog(s, '2026-11-26')[0].comments[0].text, 'work')
  assert.match(dayLogText(s, '2026-11-28'), /Completed\n- API \(closed with sprint\)/)
})

test('the next copy of a repeating task starts without comments', () => {
  const s = addComment(start(), 'API', 'today', at(26, 10))
  const task = { ...s.tasks[0], repeat: 'daily' }
  const { tasks, spawned } = upsertTask([task], { ...task, status: 'done' })
  assert.deepEqual(spawned.comments, [])
  assert.equal(tasks.find((t) => t.id === 'API').comments.length, 1)
})

test('comments are saved and loaded', () => {
  const s = addComment(start(), 'API', 'kept\nsecond line', at(26, 10))
  const loaded = normalize(JSON.parse(JSON.stringify(s)))
  assert.deepEqual(loaded.tasks[0].comments, s.tasks[0].comments)
  const bad = normalize({ version: 2, tasks: [{ id: 'a', comments: [{ text: 'x', at: 'nonsense' }, null, 5] }] })
  assert.deepEqual(bad.tasks[0].comments, [])
  assert.deepEqual(normalize({ version: 2, tasks: [{ id: 'a' }] }).tasks[0].comments, [])
})
