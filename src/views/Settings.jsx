import { useState } from 'react'
import { Download, Plus, Trash2, Upload, X } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { today } from '../lib/date.js'
import { PHASES, emptyState, normalize, tasksCSV, uid } from '../lib/model.js'
import { download } from '../lib/browser.js'
import { Card, Empty, Field, PageHeader } from '../components/ui.jsx'
import { CommonChecks } from '../components/checklist.jsx'

function Templates() {
  const { state, setState, remove } = useApp()
  const [selected, setSelected] = useState(state.templates[0]?.id)
  const template = state.templates.find((t) => t.id === selected) ?? state.templates[0]
  const change = (fields) =>
    setState((s) => ({ ...s, templates: s.templates.map((t) => (t.id === template.id ? { ...t, ...fields } : t)) }))
  const setItem = (index, fields) => change({ items: template.items.map((x, i) => (i === index ? { ...x, ...fields } : x)) })
  const create = () => {
    const t = { id: uid(), name: 'New checklist', items: [] }
    setState((s) => ({ ...s, templates: [...s.templates, t] }))
    setSelected(t.id)
  }

  return (
    <Card
      title="Checklist templates"
      action={
        <button className="btn small" onClick={create}>
          <Plus size={14} /> Template
        </button>
      }
    >
      {!template ? (
        <Empty title="No templates" />
      ) : (
        <>
          <div className="chips">
            {state.templates.map((t) => (
              <button key={t.id} className={t.id === template.id ? 'chip on' : 'chip'} onClick={() => setSelected(t.id)}>
                {t.name || 'Unnamed'}
                <span>{t.items.length}</span>
              </button>
            ))}
          </div>
          <div className="template-head">
            <input value={template.name} onChange={(e) => change({ name: e.target.value })} aria-label="Template name" />
            <button className="btn ghost danger-text" onClick={() => remove('templates', template.id, 'Template')}>
              <Trash2 size={15} /> Delete
            </button>
          </div>
          {PHASES.map((phase) => (
            <div key={`${template.id}-${phase}`}>
              <h3>{phase}</h3>
              {template.items.map(
                (item, i) =>
                  item.phase === phase && (
                    <div className="subtask" key={i}>
                      <input value={item.text} onChange={(e) => setItem(i, { text: e.target.value })} aria-label={`${phase} step`} />
                      <button className="icon-btn" aria-label="Remove step" onClick={() => change({ items: template.items.filter((_, x) => x !== i) })}>
                        <X size={15} />
                      </button>
                    </div>
                  )
              )}
              <button className="link" onClick={() => change({ items: [...template.items, { phase, text: '' }] })}>
                <Plus size={14} /> Add step
              </button>
            </div>
          ))}
          <p className="muted">Changes apply to releases you create from now on.</p>
        </>
      )}
    </Card>
  )
}

function Team() {
  const { state, setState } = useApp()
  const [name, setName] = useState('')
  const add = (e) => {
    e.preventDefault()
    const n = name.trim()
    if (!n || state.members.some((m) => m.toLowerCase() === n.toLowerCase())) return
    setState((s) => ({ ...s, members: [...s.members, n] }))
    setName('')
  }
  return (
    <Card title="Team members">
      <div className="chips">
        {state.members.map((m) => (
          <span className="chip" key={m}>
            {m}
            <button className="icon-btn" aria-label={`Remove ${m}`} onClick={() => setState((s) => ({ ...s, members: s.members.filter((x) => x !== m) }))}>
              <X size={13} />
            </button>
          </span>
        ))}
        {!state.members.length && <span className="muted">No members yet.</span>}
      </div>
      <form className="template-head" onSubmit={add}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Member name" aria-label="Member name" />
        <button className="btn">Add</button>
      </form>
      <p className="muted">Removing a member keeps their name on existing tasks.</p>
    </Card>
  )
}

export default function Settings({ install }) {
  const { state, setState, confirm, toast } = useApp()
  const setting = (key) => (e) => setState((s) => ({ ...s, settings: { ...s.settings, [key]: e.target.value } }))

  const backup = () => {
    const at = new Date().toISOString()
    download(`daily-work-backup-${today()}.json`, JSON.stringify({ ...state, lastBackupAt: at }, null, 2), 'application/json')
    setState((s) => ({ ...s, lastBackupAt: at }))
  }

  const restore = async (e) => {
    const input = e.target
    const file = input.files[0]
    if (!file) return
    try {
      const raw = JSON.parse(await file.text())
      if (!raw || !(Array.isArray(raw.tasks) || Array.isArray(raw.todos) || Array.isArray(raw.releases))) throw new Error()
      const next = normalize(raw)
      const ok = await confirm({
        title: 'Restore backup?',
        message: `This replaces your current data with ${next.sprints.length} sprint(s), ${next.tasks.length} task(s), ${next.releases.length} release(s) and ${next.notes.length} note(s).`,
        ok: 'Replace data',
        danger: true,
      })
      if (ok) {
        setState(next)
        toast('Backup restored')
      }
    } catch {
      toast('That file is not a Daily Work backup')
    } finally {
      input.value = ''
    }
  }

  const erase = async () => {
    const ok = await confirm({
      title: 'Erase all data?',
      message: 'All sprints, tasks, releases, notes, members and templates in this browser will be removed. This cannot be undone.',
      ok: 'Erase everything',
      danger: true,
    })
    if (ok) setState(emptyState())
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className="columns">
        <div>
          <Card title="Preferences">
            <div className="grid-form">
              <Field label="Your name">
                <input value={state.settings.name} onChange={setting('name')} placeholder="Shown on the dashboard" />
              </Field>
              <Field label="Theme">
                <select value={state.settings.theme} onChange={setting('theme')}>
                  <option value="system">Match system</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </Field>
            </div>
            {install && (
              <button className="btn" onClick={install}>
                <Download size={15} /> Install app
              </button>
            )}
          </Card>
          <Team />
          <Card title="Data and backup">
            <p className="muted">
              Everything is stored in this browser only. Last backup:{' '}
              {state.lastBackupAt ? new Date(state.lastBackupAt).toLocaleString('en-GB') : 'never'}.
            </p>
            <div className="actions wrap">
              <button className="btn" onClick={backup}>
                <Download size={15} /> Download backup
              </button>
              <label className="btn ghost">
                <Upload size={15} /> Restore backup
                <input type="file" accept=".json,application/json" onChange={restore} className="visually-hidden" />
              </label>
              <button className="btn ghost" onClick={() => download(`tasks-${today()}.csv`, '﻿' + tasksCSV(state), 'text/csv')}>
                Export tasks CSV
              </button>
              <button className="btn ghost danger-text" onClick={erase}>
                <Trash2 size={15} /> Erase all data
              </button>
            </div>
          </Card>
        </div>
        <div>
          <CommonChecks />
          <Templates />
          <Card title="Keyboard shortcuts">
            <dl className="shortcuts">
              <dt>
                <kbd>Ctrl</kbd> <kbd>K</kbd>
              </dt>
              <dd>Search everything</dd>
              <dt>
                <kbd>N</kbd>
              </dt>
              <dd>New task</dd>
              <dt>
                <kbd>Esc</kbd>
              </dt>
              <dd>Close a dialog</dd>
            </dl>
          </Card>
        </div>
      </div>
    </>
  )
}
