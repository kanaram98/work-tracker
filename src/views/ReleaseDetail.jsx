import { useState } from 'react'
import { AlertTriangle, ArrowLeft, Copy, CopyPlus, Download, FileText, Plus, Save, Trash2, X } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { countdown, today } from '../lib/date.js'
import { PHASES, RELEASE_STATUSES, RISKS, isClosed, newRelease, newTask, progressOf, releaseNotes, uid } from '../lib/model.js'
import { copyText, download, go } from '../lib/browser.js'
import { Card, Empty, Field, Modal, Options, PageHeader, Progress } from '../components/ui.jsx'
import { QuickAdd, TaskList } from '../components/tasks.jsx'

function Phase({ phase, release }) {
  const { saveRelease } = useApp()
  const [text, setText] = useState('')
  const items = release.checklist.filter((c) => c.phase === phase)
  const p = progressOf(items)
  const setList = (checklist) => saveRelease(release.id, { checklist })
  const change = (id, fields) => setList(release.checklist.map((c) => (c.id === id ? { ...c, ...fields } : c)))
  const add = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    setList([...release.checklist, { id: uid(), text: text.trim(), phase, done: false }])
    setText('')
  }
  return (
    <div className="phase">
      <div className="between">
        <h3>{phase}</h3>
        <span className="muted">
          {p.done}/{p.total}
        </span>
      </div>
      <Progress value={p.pct} />
      <ul>
        {items.map((c) => (
          <li key={c.id} className={c.done ? 'done' : ''}>
            <input type="checkbox" checked={c.done} aria-label={c.text} onChange={() => change(c.id, { done: !c.done })} />
            <input className="bare" value={c.text} aria-label="Checklist item" onChange={(e) => change(c.id, { text: e.target.value })} />
            <button className="icon-btn" aria-label={`Remove ${c.text}`} onClick={() => setList(release.checklist.filter((x) => x.id !== c.id))}>
              <X size={15} />
            </button>
          </li>
        ))}
      </ul>
      <form className="add-item" onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Add ${phase.toLowerCase()} step`} />
        <button className="icon-btn" aria-label={`Add ${phase} step`}>
          <Plus size={16} />
        </button>
      </form>
    </div>
  )
}

export default function ReleaseDetail({ id }) {
  const { state, setState, saveRelease, addRelease, remove, confirm, toast, editTask } = useApp()
  const [notes, setNotes] = useState('')
  const release = state.releases.find((r) => r.id === id)

  if (!release) {
    return (
      <Card>
        <Empty title="Release not found">
          <button className="btn" onClick={() => go('releases')}>
            Back to releases
          </button>
        </Empty>
      </Card>
    )
  }

  const p = progressOf(release.checklist)
  const tasks = state.tasks.filter((t) => t.releaseId === release.id)
  const openTasks = tasks.filter((t) => t.status !== 'done')
  const blocked = tasks.filter((t) => t.status === 'blocked')
  const beforeShip = release.checklist.filter((c) => !c.done && c.phase !== 'Post-release')
  const set = (key) => (e) => saveRelease(id, { [key]: e.target.value })

  const warnings = [
    !isClosed(release) && release.date && release.date < today() && 'The target date has passed.',
    !isClosed(release) && blocked.length && `${blocked.length} linked task(s) are blocked.`,
    !isClosed(release) && release.risk === 'high' && !release.rollback.trim() && 'High risk release without a rollback plan.',
    release.status === 'released' && p.done < p.total && `${p.total - p.done} checklist item(s) are still open.`,
  ].filter(Boolean)

  const setStatus = async (e) => {
    const status = e.target.value
    if (status === 'released' && (beforeShip.length || openTasks.length)) {
      const ok = await confirm({
        title: 'Mark as released?',
        message: `${beforeShip.length} pre-release or deployment step(s) and ${openTasks.length} linked task(s) are still open.`,
        ok: 'Release anyway',
      })
      if (!ok) return
    }
    saveRelease(id, { status })
  }

  const clone = () => {
    const copy = newRelease({
      ...release,
      id: uid(),
      name: `${release.name} (copy)`,
      date: '',
      status: 'planning',
      releasedAt: '',
      createdAt: new Date().toISOString(),
    })
    copy.checklist = release.checklist.map((c) => ({ ...c, id: uid(), done: false }))
    addRelease(copy)
    go(`releases/${copy.id}`)
    toast('Release duplicated')
  }

  const saveTemplate = () => {
    setState((s) => ({
      ...s,
      templates: [
        ...s.templates,
        { id: uid(), name: `${release.name} checklist`, items: release.checklist.map(({ text, phase }) => ({ text, phase })) },
      ],
    }))
    toast('Checklist saved as a template')
  }

  const del = async () => {
    const ok = await confirm({ title: 'Delete release?', message: `${release.name} and its checklist will be deleted. Linked tasks are kept.`, ok: 'Delete', danger: true })
    if (!ok) return
    remove('releases', id, 'Release')
    go('releases')
  }

  return (
    <>
      <button className="link back" onClick={() => go('releases')}>
        <ArrowLeft size={15} /> All releases
      </button>
      <PageHeader title={release.name || 'Untitled release'} subtitle={isClosed(release) ? release.project : countdown(release.date)}>
        <button className="btn ghost" onClick={() => setNotes(releaseNotes(release, state.tasks))}>
          <FileText size={15} /> Release notes
        </button>
        <button className="btn ghost" onClick={clone}>
          <CopyPlus size={15} /> Duplicate
        </button>
        <button className="btn ghost" onClick={saveTemplate} disabled={!release.checklist.length}>
          <Save size={15} /> Save as template
        </button>
        <button className="btn ghost danger-text" onClick={del}>
          <Trash2 size={15} /> Delete
        </button>
      </PageHeader>

      {warnings.map((w) => (
        <div className="banner" key={w}>
          <AlertTriangle size={16} />
          <span>{w}</span>
        </div>
      ))}

      <Card>
        <div className="between">
          <strong>Readiness {p.pct}%</strong>
          <span className="muted">
            {p.done}/{p.total} checks · {tasks.length - openTasks.length}/{tasks.length} tasks done
          </span>
        </div>
        <Progress value={p.pct} />
        <div className="grid-form three">
          <Field label="Name">
            <input value={release.name} onChange={set('name')} />
          </Field>
          <Field label="Status">
            <select value={release.status} onChange={setStatus}>
              <Options list={RELEASE_STATUSES} />
            </select>
          </Field>
          <Field label="Target date">
            <input type="date" value={release.date} onChange={set('date')} />
          </Field>
          <Field label="Project">
            <input value={release.project} onChange={set('project')} />
          </Field>
          <Field label="Owner">
            <input value={release.owner} onChange={set('owner')} />
          </Field>
          <Field label="Risk">
            <select value={release.risk} onChange={set('risk')}>
              <Options list={RISKS} />
            </select>
          </Field>
        </div>
        <div className="grid-form">
          <Field label="Scope and plan">
            <textarea rows={4} value={release.scope} onChange={set('scope')} placeholder="What ships in this release?" />
          </Field>
          <Field label="Rollback plan">
            <textarea rows={4} value={release.rollback} onChange={set('rollback')} placeholder="How do we undo it if something breaks?" />
          </Field>
        </div>
      </Card>

      <Card title="Checklist">
        <div className="phases">
          {PHASES.map((phase) => (
            <Phase key={`${id}-${phase}`} phase={phase} release={release} />
          ))}
        </div>
      </Card>

      <Card
        title="Linked tasks"
        action={
          <button className="link" onClick={() => editTask(newTask({ releaseId: id }))}>
            Add with details
          </button>
        }
      >
        <QuickAdd key={id} defaults={{ releaseId: id }} placeholder="Add a task to this release" />
        {tasks.length ? <TaskList tasks={tasks} /> : <Empty title="No tasks linked yet" />}
      </Card>

      {notes && (
        <Modal title="Release notes" onClose={() => setNotes('')} size="large">
          <textarea className="mono" rows={16} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="modal-foot">
            <button
              className="btn ghost"
              onClick={() => download(`${release.name.replace(/[^\w.-]+/g, '-') || 'release'}.md`, notes, 'text/markdown')}
            >
              <Download size={15} /> Download .md
            </button>
            <button className="btn" onClick={async () => toast((await copyText(notes)) ? 'Copied' : 'Could not copy. Select the text and copy it.')}>
              <Copy size={15} /> Copy
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
