import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { emptyState, normalize, uid, upsertTask, defaultSprint, TASK_STATUSES, RELEASE_STATUSES, labelOf } from './model.js'
import { closeSprint as close, createSprint, findSprint, isLocked, startSprint as start } from './sprints.js'
import { go } from './browser.js'

const KEY = 'daily-work-v2'
const OLD_KEY = 'daily-work-v1'

function load() {
  let raw = null
  try {
    raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)
    return raw ? normalize(JSON.parse(raw)) : emptyState()
  } catch {
    // Keep unreadable data aside so that saving does not destroy it.
    try {
      if (raw) localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, raw)
    } catch {}
    return emptyState()
  }
}

const log = (state, text) => ({
  ...state,
  activity: [{ id: uid(), at: new Date().toISOString(), text }, ...state.activity].slice(0, 60),
})

const addMember = (members, name) =>
  !name || members.some((m) => m.toLowerCase() === name.toLowerCase()) ? members : [...members, name]

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

export function Provider({ children }) {
  const [state, setState] = useState(load)
  const [toasts, setToasts] = useState([])
  const [saveError, setSaveError] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [editing, setEditing] = useState(null) // task open in the editor
  const ref = useRef(state)
  ref.current = state

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
      setSaveError(false)
    } catch {
      setSaveError(true)
    }
  }, [state])

  // Keep several open tabs in step.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== KEY || !e.newValue) return
      try {
        setState(normalize(JSON.parse(e.newValue)))
      } catch {}
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback(
    (text, action) => {
      const id = uid()
      setToasts((t) => [...t.slice(-2), { id, text, action }])
      setTimeout(() => dismiss(id), action ? 7000 : 3000)
    },
    [dismiss]
  )
  const confirm = useCallback((options) => new Promise((resolve) => setDialog({ ...options, resolve })), [])

  /** Returns false when the change is not allowed. */
  const saveTask = (input) => {
    const current = ref.current
    const prev = current.tasks.find((t) => t.id === input.id)
    if (prev && isLocked(current, prev)) {
      toast('This task belongs to a closed sprint and cannot be changed')
      return false
    }
    const task = { ...input, sprintId: input.sprintId || defaultSprint(current.sprints)?.id || '' }
    const sprint = findSprint(current, task.sprintId)
    if (!sprint || sprint.status === 'closed') {
      toast('Choose an open sprint. Every task belongs to a sprint.', { label: 'Sprints', run: () => go('sprints') })
      return false
    }
    const { spawned } = upsertTask(ref.current.tasks, task)
    setState((s) => {
      // Comments are saved on their own, so an editor opened earlier must not overwrite newer ones.
      const comments = s.tasks.find((t) => t.id === task.id)?.comments ?? task.comments
      let next = { ...s, tasks: upsertTask(s.tasks, { ...task, comments }).tasks, members: addMember(s.members, task.assignee) }
      if (!prev) next = log(next, `Added task "${task.title}"`)
      else if (prev.status !== task.status) {
        next = log(next, `"${task.title}" moved to ${labelOf(TASK_STATUSES, task.status)}`)
      }
      return next
    })
    if (spawned) toast(`Next "${task.title}" scheduled for ${spawned.due}`)
    return true
  }

  const addSprint = (fields, startNow) => {
    // Created once here, so that the update below always adds the same sprint.
    const { sprint } = createSprint(ref.current, fields, false)
    setState((s) => {
      let next = { ...s, sprints: [...s.sprints, sprint] }
      if (startNow) next = start(next, sprint.id)
      return log(next, `${startNow ? 'Started' : 'Created'} ${sprint.name}`)
    })
    toast(`${sprint.name} ${startNow ? 'started' : 'created'}`)
  }

  const saveSprint = (id, changes) =>
    setState((s) => ({
      ...s,
      sprints: s.sprints.map((x) => (x.id === id && x.status !== 'closed' ? { ...x, ...changes } : x)),
    }))

  const startSprint = (id) =>
    setState((s) => {
      const next = start(s, id)
      return next === s ? s : log(next, `Started ${findSprint(s, id).name}`)
    })

  const closeSprint = (id) => {
    const name = findSprint(ref.current, id)?.name
    setState((s) => {
      const next = close(s, id)
      return next === s ? s : log(next, `Closed ${name}`)
    })
    toast(`${name} closed`)
  }

  const saveRelease = (id, changes) =>
    setState((s) => {
      const prev = s.releases.find((r) => r.id === id)
      if (!prev) return s
      const next = { ...prev, ...changes }
      if (changes.status && changes.status !== prev.status) {
        next.releasedAt = changes.status === 'released' ? new Date().toISOString() : ''
      }
      let out = { ...s, releases: s.releases.map((r) => (r.id === id ? next : r)) }
      if (next.status !== prev.status) {
        out = log(out, `${next.name} is now ${labelOf(RELEASE_STATUSES, next.status)}`)
      }
      return out
    })

  const addRelease = (release) =>
    setState((s) =>
      log(
        { ...s, releases: [release, ...s.releases], members: addMember(s.members, release.owner) },
        `Created release ${release.name}`
      )
    )

  /** Delete from tasks, releases, notes or templates, with an undo option. */
  const remove = (collection, id, label) => {
    const index = ref.current[collection].findIndex((x) => x.id === id)
    if (index < 0) return
    const item = ref.current[collection][index]
    if (collection === 'tasks' && isLocked(ref.current, item)) {
      toast('This task belongs to a closed sprint and cannot be deleted')
      return
    }
    setState((s) => ({ ...s, [collection]: s[collection].filter((x) => x.id !== id) }))
    toast(`${label} deleted`, {
      label: 'Undo',
      run: () =>
        setState((s) => {
          if (s[collection].some((x) => x.id === id)) return s
          // A task cannot be put back into a sprint that has been closed in the meantime.
          if (collection === 'tasks' && isLocked(s, item)) return s
          const copy = [...s[collection]]
          copy.splice(index, 0, item)
          return { ...s, [collection]: copy }
        }),
    })
  }

  const value = {
    state,
    setState,
    saveTask,
    addSprint,
    saveSprint,
    startSprint,
    closeSprint,
    saveRelease,
    addRelease,
    remove,
    toast,
    toasts,
    dismiss,
    confirm,
    dialog,
    setDialog,
    editing,
    editTask: setEditing,
    saveError,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
