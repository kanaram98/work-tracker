import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyState, newSprint, newTask, normalize, upsertTask } from '../src/lib/model.js'
import { closePlan, closeSprint, isLocked, sprintReport, sprintStats, startSprint, suggestSprint } from '../src/lib/sprints.js'

const sprint = (id, status, start = '2026-11-23', end = '2026-12-06') => newSprint({ id, name: id, status, start, end })
const task = (id, fields) => newTask({ id, title: id, sprintId: 'S1', ...fields })
const build = (sprints, tasks) => ({ ...emptyState(), sprints, tasks })

test('only one sprint can be active', () => {
  let s = build([sprint('S1', 'active'), sprint('S2', 'planned')], [])
  assert.equal(startSprint(s, 'S2'), s)
  s = closeSprint(s, 'S1')
  assert.equal(startSprint(s, 'S2').sprints[1].status, 'active')
  assert.equal(startSprint(s, 'S1'), s) // closed stays closed
})

test('closing marks unfinished tasks done and keeps them in the sprint', () => {
  const s = build(
    [sprint('S1', 'active'), sprint('S2', 'planned')],
    [
      task('finished', { status: 'done', completedAt: '2026-11-25T10:00:00Z' }),
      task('open'),
      task('blocked', { status: 'blocked' }),
      task('daily', { repeat: 'daily', due: '2026-11-28' }),
      task('other', { sprintId: 'S2' }),
    ]
  )
  const after = closeSprint(s, 'S1', new Date('2026-11-28T10:00:00Z'))
  const get = (id) => after.tasks.find((t) => t.id === id)
  for (const id of ['open', 'blocked']) {
    assert.equal(get(id).status, 'done')
    assert.equal(get(id).sprintId, 'S1')
    assert.equal(get(id).autoCompleted, true)
    assert.ok(isLocked(after, get(id)))
  }
  assert.equal(get('finished').completedAt, '2026-11-25T10:00:00Z')
  assert.equal(get('finished').autoCompleted, false)
  assert.equal(get('daily').sprintId, 'S2')
  assert.equal(get('daily').status, 'todo')
  assert.equal(get('other').status, 'todo')
  assert.deepEqual(
    (({ total, done, finished, auto }) => ({ total, done, finished, auto }))(sprintStats(after, 'S1')),
    { total: 3, done: 3, finished: 1, auto: 2 }
  )
  assert.match(sprintReport(after, after.sprints[0]), /Marked done at sprint close\n- open/)
})

test('without a next sprint a repeating task stops', () => {
  const s = build([sprint('S1', 'active')], [task('daily', { repeat: 'daily' })])
  assert.equal(closePlan(s, 'S1').stopped.length, 1)
  const after = closeSprint(s, 'S1')
  assert.equal(after.tasks.length, 1)
  assert.equal(after.tasks[0].repeat, 'none')
})

test('a planned sprint cannot be closed', () => {
  const s = build([sprint('S1', 'planned')], [task('a')])
  assert.equal(closeSprint(s, 'S1'), s)
})

test('the next copy of a repeating task stays in a sprint', () => {
  const t = task('daily', { repeat: 'daily', due: '2026-11-28' })
  assert.equal(upsertTask([t], { ...t, status: 'done' }).spawned.sprintId, 'S1')
})

test('tasks saved before sprints get one', () => {
  const raw = { version: 2, tasks: [{ id: 'a', title: 'A', status: 'todo' }, { id: 'b', title: 'B', status: 'done' }] }
  const s = normalize(raw)
  assert.equal(s.sprints.length, 1)
  assert.equal(s.sprints[0].status, 'active')
  assert.ok(s.tasks.every((t) => t.sprintId === s.sprints[0].id))
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(s))), s)
  assert.equal(normalize({ version: 2 }).sprints.length, 0)
})

test('saved sprints are checked', () => {
  const s = normalize({
    version: 2,
    sprints: [sprint('S1', 'active'), sprint('S2', 'active'), sprint('S3', 'closed')],
    tasks: [task('a', { sprintId: 'S3' }), task('b', { sprintId: 'gone' })],
  })
  assert.deepEqual(s.sprints.map((x) => x.status), ['active', 'planned', 'closed'])
  assert.equal(s.tasks[0].status, 'done')
  assert.equal(s.tasks[1].sprintId, 'S1')
})

test('the next sprint follows the last one', () => {
  const s = build([sprint('Sprint 4', 'active')], [])
  assert.deepEqual(suggestSprint(s, '2026-11-28'), { name: 'Sprint 5', goal: '', start: '2026-12-07', end: '2026-12-20' })
})
