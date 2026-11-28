import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyState, newSprint, normalize } from '../src/lib/model.js'
import { addCheck, changeCheck, closeSprint, removeCheck, sprintChecklist, sprintReport } from '../src/lib/sprints.js'

const start = () => ({
  ...emptyState(),
  sprints: [newSprint({ id: 'A', name: 'A', status: 'active' }), newSprint({ id: 'B', name: 'B' })],
})
const texts = (s, i) => sprintChecklist(s, s.sprints[i]).map((c) => c.text)
const done = (s, i) => sprintChecklist(s, s.sprints[i]).filter((c) => c.done).map((c) => c.id)

test('common items are in every sprint, own items in one', () => {
  let s = start()
  s = addCheck(s, 'A', { id: 'ui', text: 'Check UI' }, false)
  s = addCheck(s, 'A', { id: 'perf', text: 'Check speed' }, true)
  assert.deepEqual(texts(s, 0), ['All test cases passed', 'Code reviewed and merged', 'Check speed', 'Check UI'])
  assert.deepEqual(texts(s, 1), ['All test cases passed', 'Code reviewed and merged', 'Check speed'])
})

test('each sprint is ticked separately', () => {
  let s = addCheck(start(), 'A', { id: 'ui', text: 'Check UI' }, false)
  s = changeCheck(s, 'A', 'check-tests', { done: true })
  s = changeCheck(s, 'A', 'ui', { done: true })
  assert.deepEqual(done(s, 0), ['check-tests', 'ui'])
  assert.deepEqual(done(s, 1), [])
  s = changeCheck(s, 'A', 'check-tests', { done: false })
  s = removeCheck(s, 'A', 'ui')
  assert.deepEqual(done(s, 0), [])
  assert.equal(texts(s, 0).length, 2)
})

test('a closed sprint keeps its checklist', () => {
  let s = addCheck(start(), 'A', { id: 'ui', text: 'Check UI' }, false)
  s = changeCheck(s, 'A', 'check-tests', { done: true })
  s = closeSprint(s, 'A')
  const before = sprintChecklist(s, s.sprints[0])
  s = { ...s, commonChecks: [{ id: 'new', text: 'New rule' }] }
  s = changeCheck(s, 'A', 'ui', { done: true })
  s = removeCheck(s, 'A', 'ui')
  s = addCheck(s, 'A', { id: 'late', text: 'Late' }, false)
  assert.deepEqual(sprintChecklist(s, s.sprints[0]), before)
  assert.deepEqual(done(s, 0), ['check-tests'])
  assert.deepEqual(texts(s, 1), ['New rule'])
  assert.match(sprintReport(s, s.sprints[0]), /- \[x\] All test cases passed\n- \[ \] Code reviewed and merged\n- \[ \] Check UI/)
})

test('checklists are saved and loaded', () => {
  let s = changeCheck(addCheck(start(), 'B', { id: 'ui', text: 'UI' }, false), 'B', 'check-tests', { done: true })
  s = normalize(JSON.parse(JSON.stringify(s)))
  assert.deepEqual(done(s, 1), ['check-tests'])
  assert.equal(texts(s, 1).length, 3)
  assert.equal(normalize({ version: 2 }).commonChecks.length, 2)
  assert.equal(normalize({ version: 2, commonChecks: [] }).commonChecks.length, 0)
})
