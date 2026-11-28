import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addMinutes } from '../src/lib/date.js'
import { emptyState, newRelease, newTask, normalize, parseQuickAdd, upsertTask } from '../src/lib/model.js'
import { dismissAlert, dueAlerts, nextReminder, snoozeAlert, toICS, upcomingAlerts } from '../src/lib/reminders.js'

const NOW = '2026-11-28T10:00'
const reminder = (fields) => ({ id: 'a', text: 'Call', at: '2026-11-28T09:00', repeat: 'none', repeatDay: 0, snoozeUntil: '', done: false, ...fields })
const state = (fields) => ({ ...emptyState(), ...fields })

test('time helpers', () => {
  assert.equal(addMinutes('2026-11-30T23:55', 10), '2026-12-01T00:05')
  assert.equal(nextReminder('2026-11-20T09:00', 'daily', '2026-11-28T08:00'), '2026-11-28T09:00')
  assert.equal(nextReminder('2026-11-20T09:00', 'daily', NOW), '2026-11-29T09:00')
  assert.equal(nextReminder('2026-11-27T09:00', 'weekdays', NOW), '2026-11-30T09:00')
})

test('due, snooze and done', () => {
  let s = state({ reminders: [reminder()] })
  const [alert] = dueAlerts(s, NOW)
  assert.equal(alert.title, 'Call')
  s = snoozeAlert(s, alert, '2026-11-28T11:00')
  assert.equal(dueAlerts(s, NOW).length, 0)
  assert.equal(upcomingAlerts(s, NOW)[0].at, '2026-11-28T11:00')
  s = dismissAlert(s, alert, '2026-11-28T11:00')
  assert.equal(s.reminders[0].done, true)
  assert.equal(dueAlerts(s, '2026-12-01T00:00').length, 0)
})

test('a repeating reminder keeps its time after a snooze', () => {
  let s = state({ reminders: [reminder({ repeat: 'daily' })] })
  s = snoozeAlert(s, dueAlerts(s, NOW)[0], '2026-11-28T10:10')
  s = dismissAlert(s, dueAlerts(s, '2026-11-28T10:10')[0], '2026-11-28T10:10')
  assert.equal(s.reminders[0].at, '2026-11-29T09:00')
  assert.equal(s.reminders[0].snoozeUntil, '')
})

test('task reminders stop when the task is done and move with a repeating task', () => {
  const task = newTask({ title: 'Report', due: '2026-11-28', remindAt: '2026-11-27T17:00', repeat: 'weekly' })
  const s = state({ tasks: [task], settings: { ...emptyState().settings, summaryOn: false } })
  assert.equal(dueAlerts(s, NOW).length, 1)
  const { tasks, spawned } = upsertTask(s.tasks, { ...task, status: 'done' }, new Date(2026, 10, 28, 10))
  assert.equal(spawned.due, '2026-12-05')
  assert.equal(spawned.remindAt, '2026-12-04T17:00')
  assert.equal(dueAlerts({ ...s, tasks }, NOW).length, 0)
})

test('automatic alerts', () => {
  const release = newRelease({ name: 'v1', date: '2026-11-29' })
  let s = state({ releases: [release], tasks: [newTask({ title: 't', due: '2026-11-28' })] })
  assert.equal(dueAlerts(s, '2026-11-28T09:00').length, 0) // before the chosen time
  const alerts = dueAlerts(s, NOW)
  assert.deepEqual(alerts.map((a) => a.kind).sort(), ['release', 'summary'])
  for (const a of alerts) s = dismissAlert(s, a, NOW)
  assert.equal(dueAlerts(s, NOW).length, 0)
  assert.equal(dueAlerts(s, '2026-11-29T10:00').length, 2) // new day, new alerts
})

test('quick add reminder', () => {
  const at = (text) => parseQuickAdd(text, [], '2026-11-28', NOW).remindAt
  assert.equal(at('x remind:4pm'), '2026-11-28T16:00')
  assert.equal(at('x remind:9:15'), '2026-11-29T09:15') // already passed today
  assert.equal(at('x due:mon remind:12am'), '2026-11-30T00:00')
  assert.equal(parseQuickAdd('x remind:25:00', [], '2026-11-28', NOW).title, 'x remind:25:00')
})

test('saved reminders are checked', () => {
  const s = normalize({ version: 2, reminders: [reminder(), { id: 'b', at: 'soon' }, null] })
  assert.equal(s.reminders.length, 1)
  assert.equal(s.settings.summaryTime, '09:30')
})

test('calendar file', () => {
  const s = state({
    reminders: [reminder({ text: 'Pay; vendor, now ' + 'बहुत '.repeat(30), at: '2027-01-31T09:00', repeat: 'monthly', repeatDay: 31 })],
  })
  const ics = toICS(s, NOW)
  assert.match(ics, /DTSTART:20270131T090000\r\n/)
  assert.match(ics, /BYMONTHDAY=28,29,30,31;BYSETPOS=-1/)
  assert.match(ics, /SUMMARY:Pay\\; vendor\\, now/)
  assert.ok(ics.split('\r\n').every((line) => Buffer.byteLength(line) <= 75))
})
