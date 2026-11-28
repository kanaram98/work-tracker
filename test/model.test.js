import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextOccurrence, prevWorkday, fmtDate } from '../src/lib/date.js'
import { newTask, normalize, parseQuickAdd, releaseNotes, sampleData, standupText, tasksCSV, upsertTask, weeklyText } from '../src/lib/model.js'

test('dates', () => {
  assert.equal(prevWorkday('2026-11-30'), '2026-11-27') // Monday -> Friday
  assert.equal(fmtDate('2026-11-29', '2026-11-28'), 'Tomorrow')
  assert.equal(nextOccurrence('2026-11-27', 'weekdays', '2026-11-27'), '2026-11-30')
  assert.equal(nextOccurrence('2026-11-01', 'weekly', '2026-11-28'), '2026-11-29')
  assert.equal(nextOccurrence('2027-01-31', 'monthly', '2027-01-31', 31), '2027-02-28')
  assert.equal(nextOccurrence('2027-02-28', 'monthly', '2027-02-28', 31), '2027-03-31')
})

test('quick add', () => {
  const t = parseQuickAdd('Fix login !HIGH @pri #api due:tomorrow', ['Priya'], '2026-11-28')
  assert.deepEqual(t, { title: 'Fix login', priority: 'high', assignee: 'Priya', tags: ['api'], due: '2026-11-29' })
  assert.equal(parseQuickAdd('x due:sat', [], '2026-11-28').due, '2026-12-05')
  assert.equal(parseQuickAdd('x due:2026-02-31', [], '2026-11-28').title, 'x due:2026-02-31')
  assert.equal(parseQuickAdd('Check this! # now', [], '2026-11-28').title, 'Check this! # now')
})

test('repeating task spawns one next copy only', () => {
  const task = newTask({ title: 'Standup', repeat: 'daily', due: '2026-11-28' })
  const now = new Date(2026, 10, 28, 10)
  const first = upsertTask([task], { ...task, status: 'done' }, now)
  assert.equal(first.tasks.length, 2)
  assert.equal(first.spawned.due, '2026-11-29')
  assert.ok(first.tasks.find((t) => t.id === task.id).completedAt)
  const done = first.tasks.find((t) => t.id === task.id)
  const reopened = upsertTask(first.tasks, { ...done, status: 'todo' }, now)
  const again = upsertTask(reopened.tasks, { ...reopened.tasks[1], status: 'done' }, now)
  assert.equal(again.tasks.length, 2)
})

test('data from the first version is kept', () => {
  const s = normalize({
    todos: [{ id: 'a', text: 'Old todo', priority: 'high', due: '2026-12-01', done: true }],
    releases: [{ id: 'r', name: 'v1', date: '', status: 'in progress', notes: 'plan', checklist: [{ id: 'c', text: 'Deployed to production', done: true }] }],
    template: ['Code freeze done', 'Smoke test after deploy'],
  })
  assert.equal(s.tasks[0].title, 'Old todo')
  assert.equal(s.tasks[0].status, 'done')
  assert.equal(s.releases[0].status, 'progress')
  assert.equal(s.releases[0].scope, 'plan')
  assert.deepEqual(s.releases[0].checklist[0], { id: 'c', text: 'Deployed to production', phase: 'Deployment', done: true })
  assert.deepEqual(s.templates[0].items.map((i) => i.phase), ['Pre-release', 'Post-release'])
})

test('normalize is stable and survives bad input', () => {
  const s = normalize(sampleData('2026-11-28'))
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(s))), s)
  for (const bad of [null, 5, 'x', {}, { version: 2, tasks: [null, 3, {}], releases: 'no' }]) {
    assert.ok(Array.isArray(normalize(bad).tasks))
  }
})

test('reports', () => {
  const s = sampleData('2026-11-28')
  assert.match(standupText(s, { now: '2026-11-28' }), /Fix login timeout/)
  assert.match(weeklyText(s, { now: '2026-11-28' }), /Patch payment retry bug/)
  assert.match(releaseNotes(s.releases[0], s.tasks), /Rollback plan/)
  const csv = tasksCSV({ sprints: [], releases: [], tasks: [newTask({ title: '=HYPERLINK("x")' })] })
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`))
})
