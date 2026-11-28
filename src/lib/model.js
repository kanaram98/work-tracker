import { addDays, daysBetween, isStamp, nextOccurrence, nowStamp, parseISO, prevWorkday, toISO, today, fmtDate } from './date.js'

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export const PRIORITIES = [
  { id: 'urgent', label: 'Urgent' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
]
export const TASK_STATUSES = [
  { id: 'todo', label: 'To do' },
  { id: 'progress', label: 'In progress' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'done', label: 'Done' },
]
export const RELEASE_STATUSES = [
  { id: 'planning', label: 'Planning' },
  { id: 'progress', label: 'In development' },
  { id: 'testing', label: 'Testing' },
  { id: 'ready', label: 'Ready to ship' },
  { id: 'released', label: 'Released' },
  { id: 'rolledback', label: 'Rolled back' },
]
export const RISKS = [
  { id: 'low', label: 'Low risk' },
  { id: 'medium', label: 'Medium risk' },
  { id: 'high', label: 'High risk' },
]
export const REPEATS = [
  { id: 'none', label: 'Does not repeat' },
  { id: 'daily', label: 'Every day' },
  { id: 'weekdays', label: 'Every weekday' },
  { id: 'weekly', label: 'Every week' },
  { id: 'monthly', label: 'Every month' },
]
export const PHASES = ['Pre-release', 'Deployment', 'Post-release']
export const SPRINT_STATUSES = [{ id: 'planned' }, { id: 'active' }, { id: 'closed' }]

export const labelOf = (list, id) => list.find((x) => x.id === id)?.label ?? id
export const isClosed = (r) => r.status === 'released' || r.status === 'rolledback'

const items = (phase, texts) => texts.map((text) => ({ phase, text }))

export const defaultTemplates = () => [
  {
    id: 'standard',
    name: 'Standard release',
    items: [
      ...items('Pre-release', [
        'Scope frozen and agreed',
        'All pull requests reviewed and merged',
        'Regression tests passed',
        'QA sign-off received',
        'Database migrations reviewed',
        'Release notes written',
        'Rollback plan ready',
        'Stakeholders informed of release window',
      ]),
      ...items('Deployment', [
        'Version bumped and tagged',
        'Backup taken',
        'Environment variables and config verified',
        'Deployed to production',
      ]),
      ...items('Post-release', [
        'Smoke test passed',
        'Logs and monitoring checked',
        'Release announced to the team',
        'Tickets closed',
      ]),
    ],
  },
  {
    id: 'hotfix',
    name: 'Hotfix',
    items: [
      ...items('Pre-release', ['Root cause identified', 'Fix reviewed', 'Fix verified on staging', 'Rollback plan ready']),
      ...items('Deployment', ['Version tagged', 'Deployed to production']),
      ...items('Post-release', ['Issue confirmed resolved', 'Incident notes shared', 'Fix merged back to main branch']),
    ],
  },
]

// Fixed ids, so that loading the same data twice gives the same result.
export const defaultChecks = () => [
  { id: 'check-tests', text: 'All test cases passed' },
  { id: 'check-review', text: 'Code reviewed and merged' },
]

export const emptyState = () => ({
  version: 2,
  sprints: [],
  commonChecks: defaultChecks(), // checklist items that every sprint has
  tasks: [],
  releases: [],
  templates: defaultTemplates(),
  notes: [],
  members: [],
  activity: [],
  reminders: [],
  alertState: {}, // dismissed or snoozed automatic alerts
  settings: { theme: 'system', name: '', taskView: 'list', summaryOn: true, summaryTime: '09:30', releaseAlerts: true },
  lastBackupAt: '',
})

export const newTask = (fields = {}) => ({
  id: uid(),
  title: '',
  notes: '',
  status: 'todo',
  priority: 'medium',
  due: '',
  remindAt: '',
  tags: [],
  assignee: '',
  sprintId: '',
  releaseId: '',
  autoCompleted: false, // marked done because its sprint was closed
  subtasks: [],
  comments: [], // dated updates: the work log
  repeat: 'none',
  repeatDay: 0,
  createdAt: new Date().toISOString(),
  completedAt: '',
  ...fields,
})

export const newSprint = (fields = {}) => ({
  id: uid(),
  name: '',
  goal: '',
  start: today(),
  end: addDays(today(), 13),
  status: 'planned',
  createdAt: new Date().toISOString(),
  closedAt: '',
  checklist: [], // this sprint's own items; a closed sprint holds its whole list here
  ticked: [], // ids of common items checked in this sprint
  ...fields,
})

/** Where a new task goes: the active sprint, otherwise the next planned one. */
export const defaultSprint = (sprints) =>
  sprints.find((s) => s.status === 'active') ??
  sprints.filter((s) => s.status === 'planned').sort((a, b) => a.start.localeCompare(b.start))[0]

export const newRelease = (fields = {}, template) => ({
  id: uid(),
  name: '',
  project: '',
  owner: '',
  date: '',
  status: 'planning',
  risk: 'low',
  scope: '',
  rollback: '',
  checklist: (template?.items ?? []).map((i) => ({ id: uid(), text: i.text, phase: i.phase, done: false })),
  createdAt: new Date().toISOString(),
  releasedAt: '',
  ...fields,
})

/** Insert or update a task. Handles completion time and creates the next copy of a repeating task. */
export function upsertTask(tasks, task, now = new Date()) {
  const prev = tasks.find((t) => t.id === task.id)
  const next = { ...task }
  let spawned = null
  const justDone = next.status === 'done' && prev?.status !== 'done'
  if (next.status !== 'done') {
    next.completedAt = ''
    next.autoCompleted = false
  } else if (justDone) next.completedAt = now.toISOString()

  if (justDone && next.repeat !== 'none') {
    const day = toISO(now)
    const anchor = next.repeatDay || parseISO(next.due || day).getDate()
    const due = nextOccurrence(next.due, next.repeat, day, anchor)
    // The reminder keeps its time and its distance from the due date.
    let remindAt = ''
    if (next.remindAt) {
      const offset = next.due ? daysBetween(next.due, next.remindAt.slice(0, 10)) : 0
      remindAt = addDays(due, offset) + next.remindAt.slice(10)
    }
    spawned = newTask({
      ...next,
      id: uid(),
      status: 'todo',
      due,
      remindAt,
      repeatDay: anchor,
      subtasks: next.subtasks.map((s) => ({ ...s, id: uid(), done: false })),
      comments: [], // updates belong to the occurrence they were written on
      createdAt: now.toISOString(),
      completedAt: '',
    })
    // The series now lives on the new copy, so reopening this one cannot create duplicates.
    next.repeat = 'none'
  }

  const list = prev ? tasks.map((t) => (t.id === next.id ? next : t)) : [next, ...tasks]
  return { tasks: spawned ? [spawned, ...list] : list, spawned }
}

export function progressOf(checklist) {
  const total = checklist.length
  const done = checklist.filter((c) => c.done).length
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 }
}

const rank = (p) => PRIORITIES.findIndex((x) => x.id === p)
export const sorters = {
  priority: (a, b) => rank(a.priority) - rank(b.priority) || (a.due || '9999').localeCompare(b.due || '9999'),
  due: (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || rank(a.priority) - rank(b.priority),
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  title: (a, b) => a.title.localeCompare(b.title),
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

/** "Fix login !high @Ravi #api due:fri" -> task fields */
export function parseQuickAdd(text, members = [], now = today(), clock = nowStamp()) {
  const out = { tags: [] }
  const words = []
  let time = ''
  for (const word of text.trim().split(/\s+/)) {
    const value = word.slice(1)
    const lower = word.toLowerCase()
    if (word.startsWith('!') && PRIORITIES.some((p) => p.id === value.toLowerCase())) {
      out.priority = value.toLowerCase()
    } else if (word.startsWith('#') && value) {
      out.tags.push(value)
    } else if (word.startsWith('@') && value) {
      out.assignee = members.find((m) => m.toLowerCase().startsWith(value.toLowerCase())) ?? value
    } else if (lower.startsWith('remind:') && parseTime(lower.slice(7))) {
      time = parseTime(lower.slice(7))
    } else if (lower.startsWith('due:')) {
      const d = lower.slice(4)
      const wd = WEEKDAYS.indexOf(d.slice(0, 3))
      if (d === 'today') out.due = now
      else if (d === 'tomorrow') out.due = addDays(now, 1)
      else if (/^\d{4}-\d{2}-\d{2}$/.test(d) && toISO(parseISO(d)) === d) out.due = d
      else if (wd >= 0) out.due = addDays(now, (wd - parseISO(now).getDay() + 7) % 7 || 7)
      else words.push(word)
    } else words.push(word)
  }
  out.title = words.join(' ')
  if (time) {
    out.remindAt = `${out.due || now}T${time}`
    // Without a due date, a time that has already passed means tomorrow.
    if (!out.due && out.remindAt <= clock) out.remindAt = `${addDays(now, 1)}T${time}`
  }
  return out
}

/** "16:30", "4pm" or "4:30pm" -> "16:30" */
function parseTime(text) {
  const m = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(text)
  if (!m) return ''
  let hour = Number(m[1])
  const minute = Number(m[2] ?? 0)
  if (m[3]) {
    if (hour < 1 || hour > 12) return ''
    hour = (hour % 12) + (m[3] === 'pm' ? 12 : 0)
  }
  if (hour > 23 || minute > 59) return ''
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

const localDay = (stamp) => (stamp ? toISO(new Date(stamp)) : '')

const taskLine = (t) => {
  const extra = [t.assignee, t.due && `due ${fmtDate(t.due)}`, t.autoCompleted && 'closed with sprint']
    .filter(Boolean)
    .join(', ')
  return `- ${t.title}${extra ? ` (${extra})` : ''}`
}
const section = (title, lines) => `**${title}**\n${lines.length ? lines.join('\n') : '- None'}`

const releaseLine = (r) => {
  const p = progressOf(r.checklist)
  return `- ${r.name}: ${labelOf(RELEASE_STATUSES, r.status)}, ${r.date ? fmtDate(r.date) : 'no date'}, checklist ${p.done}/${p.total}`
}
const openReleases = (state) =>
  state.releases.filter((r) => !isClosed(r)).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))

export function standupText(state, { assignee = '', now = today() } = {}) {
  const mine = state.tasks.filter((t) => !assignee || t.assignee === assignee)
  const since = prevWorkday(now)
  const done = mine.filter((t) => t.status === 'done' && localDay(t.completedAt) >= since)
  const doing = mine
    .filter((t) => t.status === 'progress' || (t.status === 'todo' && t.due && t.due <= now))
    .sort(sorters.priority)
  const blocked = mine.filter((t) => t.status === 'blocked')
  return [
    `Standup: ${fmtLong(now)}${assignee ? ` (${assignee})` : ''}`,
    section('Done since last working day', done.map(taskLine)),
    section('Today', doing.map(taskLine)),
    section('Blockers', blocked.map(taskLine)),
    section('Releases', openReleases(state).map(releaseLine)),
  ].join('\n\n')
}

export function weeklyText(state, { assignee = '', now = today() } = {}) {
  const mine = state.tasks.filter((t) => !assignee || t.assignee === assignee)
  const from = addDays(now, -6)
  const done = mine.filter((t) => t.status === 'done' && localDay(t.completedAt) >= from)
  const shipped = state.releases.filter((r) => r.status === 'released' && localDay(r.releasedAt) >= from)
  const upcoming = mine
    .filter((t) => t.status !== 'done' && t.status !== 'blocked' && t.due && t.due <= addDays(now, 7))
    .sort(sorters.due)
  return [
    `Weekly report: ${fmtLong(from)} to ${fmtLong(now)}${assignee ? ` (${assignee})` : ''}`,
    section('Completed', done.map(taskLine)),
    section('Released', shipped.map((r) => `- ${r.name}`)),
    section('Next 7 days (including overdue)', upcoming.map(taskLine)),
    section('Blockers', mine.filter((t) => t.status === 'blocked').map(taskLine)),
    section('Open releases', openReleases(state).map(releaseLine)),
  ].join('\n\n')
}

function fmtLong(iso) {
  return parseISO(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function releaseNotes(release, tasks) {
  const linked = tasks.filter((t) => t.releaseId === release.id)
  const done = linked.filter((t) => t.status === 'done')
  const open = linked.filter((t) => t.status !== 'done')
  const p = progressOf(release.checklist)
  const out = [
    `# ${release.name}`,
    [
      release.project && `Project: ${release.project}`,
      release.owner && `Owner: ${release.owner}`,
      `Date: ${release.date ? fmtLong(release.date) : 'Not scheduled'}`,
      `Status: ${labelOf(RELEASE_STATUSES, release.status)}`,
      `Checklist: ${p.done}/${p.total} complete`,
    ]
      .filter(Boolean)
      .join('  \n'),
  ]
  if (release.scope.trim()) out.push(`## Summary\n${release.scope.trim()}`)
  const change = (t) => `- ${t.title}${t.autoCompleted ? ' (closed with sprint)' : ''}`
  if (done.length) out.push(`## Changes\n${done.map(change).join('\n')}`)
  if (open.length) out.push(`## Not yet complete\n${open.map((t) => `- ${t.title}`).join('\n')}`)
  if (release.rollback.trim()) out.push(`## Rollback plan\n${release.rollback.trim()}`)
  return out.join('\n\n') + '\n'
}

export function tasksCSV(state) {
  // A leading =, +, - or @ would be run as a formula by spreadsheet apps.
  const cell = (v) => {
    const s = String(v ?? '')
    return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
  }
  const release = (id) => state.releases.find((r) => r.id === id)?.name ?? ''
  const rows = [
    ['Title', 'Sprint', 'Status', 'Priority', 'Assignee', 'Due', 'Tags', 'Release', 'Completed', 'Notes'],
    ...state.tasks.map((t) => [
      t.title,
      state.sprints.find((s) => s.id === t.sprintId)?.name ?? '',
      labelOf(TASK_STATUSES, t.status),
      labelOf(PRIORITIES, t.priority),
      t.assignee,
      t.due,
      t.tags.join(' '),
      release(t.releaseId),
      localDay(t.completedAt),
      t.notes,
    ]),
  ]
  return rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])
const str = (v) => (typeof v === 'string' ? v : '')
const oneOf = (v, options, fallback) => (options.some((o) => o.id === v) ? v : fallback)

const phaseFor = (text) => {
  if (/deployed|deploy to|version bumped|tagged/i.test(text) && !/after deploy/i.test(text)) return 'Deployment'
  if (/smoke|after deploy|monitor|announce/i.test(text)) return 'Post-release'
  return 'Pre-release'
}

const cleanItem = (c) => ({
  id: str(c.id) || uid(),
  text: str(c.text),
  phase: PHASES.includes(c.phase) ? c.phase : phaseFor(str(c.text)),
  done: !!c.done,
})

/** Accepts saved data or a backup file from any app version and returns the current shape. */
export function normalize(raw) {
  const base = emptyState()
  if (!raw || typeof raw !== 'object') return base
  const v1 = !raw.version

  const tasks = list(v1 ? raw.todos : raw.tasks).map((t) => {
    const task = newTask({
      ...t,
      id: str(t.id) || uid(),
      title: str(t.title) || str(t.text),
      status: v1 ? (t.done ? 'done' : 'todo') : oneOf(t.status, TASK_STATUSES, 'todo'),
      priority: oneOf(t.priority, PRIORITIES, 'medium'),
      repeat: oneOf(t.repeat, REPEATS, 'none'),
      due: str(t.due),
      remindAt: isStamp(t.remindAt) ? t.remindAt : '',
      notes: str(t.notes),
      assignee: str(t.assignee),
      tags: Array.isArray(t.tags) ? t.tags.filter((x) => typeof x === 'string') : [],
      subtasks: list(t.subtasks).map((s) => ({ id: str(s.id) || uid(), text: str(s.text), done: !!s.done })),
      comments: list(t.comments)
        .filter((c) => str(c.text) && !Number.isNaN(Date.parse(c.at)))
        .map((c) => ({
          id: str(c.id) || uid(),
          text: c.text,
          at: c.at,
          date: /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : toISO(new Date(c.at)),
          editedAt: str(c.editedAt),
        })),
    })
    delete task.text
    delete task.done
    return task
  })

  const oldStatus = { planned: 'planning', 'in progress': 'progress', released: 'released' }
  const releases = list(raw.releases).map((r) => {
    const rel = newRelease({
      ...r,
      id: str(r.id) || uid(),
      name: str(r.name),
      date: str(r.date),
      project: str(r.project),
      owner: str(r.owner),
      status: v1 ? (oldStatus[r.status] ?? 'planning') : oneOf(r.status, RELEASE_STATUSES, 'planning'),
      risk: oneOf(r.risk, RISKS, 'low'),
      scope: str(r.scope) || (v1 ? str(r.notes) : ''),
      rollback: str(r.rollback),
      checklist: list(r.checklist).map(cleanItem),
    })
    delete rel.notes
    return rel
  })

  let templates = list(raw.templates).map((t) => ({
    id: str(t.id) || uid(),
    name: str(t.name) || 'Checklist',
    items: list(t.items).map((i) => {
      const { text, phase } = cleanItem(i)
      return { text, phase }
    }),
  }))
  if (!templates.length) {
    templates = base.templates
    // Keep a customised checklist from the first version of the app.
    const old = Array.isArray(raw.template) ? raw.template.filter((x) => typeof x === 'string') : []
    if (old.length) {
      templates = [
        { id: 'mine', name: 'My checklist', items: old.map((text) => ({ text, phase: phaseFor(text) })) },
        ...templates,
      ]
    }
  }

  const sprints = list(raw.sprints).map((s) =>
    newSprint({
      ...s,
      id: str(s.id) || uid(),
      name: str(s.name) || 'Sprint',
      goal: str(s.goal),
      start: str(s.start) || today(),
      end: str(s.end) || str(s.start) || today(),
      status: oneOf(s.status, SPRINT_STATUSES, 'planned'),
      closedAt: str(s.closedAt),
      checklist: list(s.checklist).map((c) => ({
        id: str(c.id) || uid(),
        text: str(c.text),
        done: !!c.done,
        common: !!c.common,
      })),
      ticked: Array.isArray(s.ticked) ? s.ticked.filter((x) => typeof x === 'string') : [],
    })
  )
  sprints.filter((s) => s.status === 'active').slice(1).forEach((s) => (s.status = 'planned'))
  // Every task belongs to a sprint. Tasks saved before sprints existed get one.
  for (const task of tasks) {
    const sprint = sprints.find((s) => s.id === task.sprintId)
    if (!sprint) {
      let target = defaultSprint(sprints)
      if (!target) {
        const n = sprints.length + 1
        target = newSprint({ id: `sprint-auto-${n}`, name: `Sprint ${n}`, status: 'active' })
        sprints.push(target)
      }
      task.sprintId = target.id
    } else if (sprint.status === 'closed' && task.status !== 'done') {
      task.status = 'done'
      task.autoCompleted = true
      task.completedAt = sprint.closedAt
    }
  }

  const members = Array.isArray(raw.members) ? raw.members.filter((m) => typeof m === 'string' && m) : []

  return {
    ...base,
    sprints,
    // An empty list is a choice; the defaults are only for data saved before checklists existed.
    commonChecks: Array.isArray(raw.commonChecks)
      ? list(raw.commonChecks).map((c) => ({ id: str(c.id) || uid(), text: str(c.text) }))
      : base.commonChecks,
    tasks,
    releases,
    templates,
    notes: list(raw.notes).map((n) => ({
      id: str(n.id) || uid(),
      title: str(n.title),
      body: str(n.body),
      pinned: !!n.pinned,
      updatedAt: str(n.updatedAt) || new Date().toISOString(),
    })),
    members,
    reminders: list(raw.reminders)
      .filter((r) => isStamp(r.at))
      .map((r) => ({
        id: str(r.id) || uid(),
        text: str(r.text),
        at: r.at,
        repeat: oneOf(r.repeat, REPEATS, 'none'),
        repeatDay: Number(r.repeatDay) || 0,
        snoozeUntil: isStamp(r.snoozeUntil) ? r.snoozeUntil : '',
        done: !!r.done,
      })),
    alertState: raw.alertState && typeof raw.alertState === 'object' ? raw.alertState : {},
    activity: list(raw.activity).slice(0, 60),
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    lastBackupAt: str(raw.lastBackupAt),
  }
}

export function sampleData(now = today()) {
  const state = emptyState()
  const at = (offset) => new Date(parseISO(addDays(now, offset))).toISOString()
  const rel = newRelease(
    {
      name: 'v2.4.0',
      project: 'Web App',
      owner: 'Priya',
      date: addDays(now, 5),
      status: 'testing',
      risk: 'medium',
      scope: 'New reporting screen and faster login.',
      rollback: 'Redeploy the previous tag and restore the pre-release backup.',
    },
    state.templates[0]
  )
  rel.checklist.slice(0, 5).forEach((c) => (c.done = true))
  const hotfix = newRelease(
    { name: 'v2.3.1 hotfix', project: 'API', owner: 'Arjun', date: addDays(now, -3), status: 'released', releasedAt: at(-3) },
    state.templates[1]
  )
  hotfix.checklist.forEach((c) => (c.done = true))
  const past = newSprint({
    name: 'Sprint 1',
    start: addDays(now, -18),
    end: addDays(now, -5),
    status: 'closed',
    closedAt: at(-5),
    checklist: defaultChecks().map((c) => ({ ...c, done: true, common: true })),
  })
  const current = newSprint({
    name: 'Sprint 2',
    goal: 'Ship the new reporting screen',
    start: addDays(now, -4),
    end: addDays(now, 9),
    status: 'active',
    checklist: [{ id: uid(), text: 'Check the reporting screen UI', done: false, common: false }],
  })
  const t = (title, f) => newTask({ title, sprintId: current.id, ...f })
  return {
    ...state,
    sprints: [past, current],
    members: ['Priya', 'Arjun', 'Neha'],
    reminders: [
      { id: uid(), text: 'Daily standup', at: `${addDays(now, 1)}T09:45`, repeat: 'weekdays', repeatDay: 0, snoozeUntil: '', done: false },
    ],
    releases: [rel, hotfix],
    tasks: [
      t('Review reporting screen pull request', {
        priority: 'high', due: now, assignee: 'Priya', tags: ['review'], releaseId: rel.id, status: 'progress',
        comments: [
          { id: uid(), text: 'Went through the API changes', at: at(-1), date: addDays(now, -1), editedAt: '' },
          { id: uid(), text: 'Asked for two fixes in the date filter', at: at(0), date: now, editedAt: '' },
        ],
      }),
      t('Fix login timeout on slow networks', { priority: 'urgent', due: addDays(now, -1), assignee: 'Arjun', tags: ['bug'], releaseId: rel.id }),
      t('Waiting for staging database access', { priority: 'high', status: 'blocked', assignee: 'Neha', releaseId: rel.id }),
      t('Prepare sprint planning', { due: addDays(now, 2), repeat: 'weekly', subtasks: [{ id: uid(), text: 'Groom backlog', done: true }, { id: uid(), text: 'Estimate stories', done: false }] }),
      t('Update API documentation', { priority: 'low', due: addDays(now, 6), assignee: 'Neha', tags: ['docs'] }),
      t('Patch payment retry bug', { status: 'done', completedAt: at(-1), assignee: 'Arjun', releaseId: hotfix.id }),
      t('Set up error monitoring', { status: 'done', completedAt: at(-8), assignee: 'Neha', sprintId: past.id }),
      t('Clean up old feature flags', { status: 'done', completedAt: at(-5), autoCompleted: true, assignee: 'Priya', sprintId: past.id }),
    ],
    notes: [
      { id: uid(), title: 'Release meeting', body: 'Agree on the release window.\nConfirm who is on call.', pinned: true, updatedAt: at(0) },
    ],
    activity: [{ id: uid(), at: at(-3), text: 'Released v2.3.1 hotfix' }],
  }
}
