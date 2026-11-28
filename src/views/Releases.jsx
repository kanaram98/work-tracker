import { useState } from 'react'
import { Plus, Rocket } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { countdown, fmtDate, today } from '../lib/date.js'
import { RELEASE_STATUSES, RISKS, isClosed, labelOf, newRelease, progressOf } from '../lib/model.js'
import { go } from '../lib/browser.js'
import { Badge, Card, Empty, Field, Modal, Options, PageHeader, Progress } from '../components/ui.jsx'

function NewRelease({ onClose }) {
  const { state, addRelease } = useApp()
  const [form, setForm] = useState({
    name: '',
    project: '',
    owner: '',
    date: '',
    risk: 'low',
    template: state.templates[0]?.id ?? '',
  })
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const submit = (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    const { template, ...fields } = form
    const release = newRelease(
      { ...fields, name: form.name.trim(), owner: form.owner.trim() },
      state.templates.find((t) => t.id === template)
    )
    addRelease(release)
    onClose()
    go(`releases/${release.id}`)
  }
  const projects = [...new Set(state.releases.map((r) => r.project).filter(Boolean))]

  return (
    <Modal title="New release" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="grid-form">
          <Field label="Release name or version" wide>
            <input value={form.name} onChange={set('name')} placeholder="v2.4.0" autoFocus required />
          </Field>
          <Field label="Project">
            <input value={form.project} onChange={set('project')} list="projects" />
          </Field>
          <Field label="Owner">
            <input value={form.owner} onChange={set('owner')} list="owners" />
          </Field>
          <Field label="Target date">
            <input type="date" value={form.date} onChange={set('date')} />
          </Field>
          <Field label="Risk">
            <select value={form.risk} onChange={set('risk')}>
              <Options list={RISKS} />
            </select>
          </Field>
          <Field label="Checklist template" wide>
            <select value={form.template} onChange={set('template')}>
              {state.templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.items.length} items)
                </option>
              ))}
              <option value="">Empty checklist</option>
            </select>
          </Field>
        </div>
        <datalist id="projects">
          {projects.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <datalist id="owners">
          {state.members.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <div className="modal-foot">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn">Create release</button>
        </div>
      </form>
    </Modal>
  )
}

export default function Releases() {
  const { state } = useApp()
  const [creating, setCreating] = useState(false)
  const [tab, setTab] = useState('active')
  const [project, setProject] = useState('')
  const now = today()
  const projects = [...new Set(state.releases.map((r) => r.project).filter(Boolean))].sort()
  const shown = state.releases
    .filter((r) => (tab === 'active' ? !isClosed(r) : isClosed(r)))
    .filter((r) => !project || r.project === project)
    .sort((a, b) =>
      tab === 'active'
        ? (a.date || '9999').localeCompare(b.date || '9999')
        : (b.date || '').localeCompare(a.date || '')
    )

  return (
    <>
      <PageHeader title="Releases" subtitle="Plan, track and ship">
        {!!projects.length && (
          <select value={project} onChange={(e) => setProject(e.target.value)} aria-label="Project">
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        )}
        <div className="segmented">
          <button className={tab === 'active' ? 'on' : ''} onClick={() => setTab('active')}>
            Active
          </button>
          <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
            History
          </button>
        </div>
        <button className="btn" onClick={() => setCreating(true)}>
          <Plus size={16} /> New release
        </button>
      </PageHeader>

      <div className="release-grid">
        {shown.map((r) => {
          const p = progressOf(r.checklist)
          const linked = state.tasks.filter((t) => t.releaseId === r.id)
          const blocked = linked.filter((t) => t.status === 'blocked').length
          return (
            <button className="card release-card" key={r.id} onClick={() => go(`releases/${r.id}`)}>
              <span className="between">
                <strong>{r.name}</strong>
                <Badge tone={`r-${r.status}`}>{labelOf(RELEASE_STATUSES, r.status)}</Badge>
              </span>
              <span className="muted">{[r.project, r.owner].filter(Boolean).join(' · ') || 'No project or owner'}</span>
              <Progress value={p.pct} />
              <span className="between muted">
                <span>
                  {p.done}/{p.total} checks · {p.pct}%
                </span>
                <span>
                  {linked.filter((t) => t.status === 'done').length}/{linked.length} tasks
                </span>
              </span>
              <span className="meta">
                <Badge tone={`risk-${r.risk}`}>{labelOf(RISKS, r.risk)}</Badge>
                {!!blocked && <Badge tone="s-blocked">{blocked} blocked</Badge>}
                <span className={!isClosed(r) && r.date && r.date < now ? 'late' : ''}>
                  {r.date ? fmtDate(r.date) : 'No date'}
                  {!isClosed(r) && r.date ? ` · ${countdown(r.date)}` : ''}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      {!shown.length && (
        <Card>
          <Empty icon={Rocket} title={tab === 'active' ? 'No active releases' : 'No past releases yet'}>
            {tab === 'active' ? 'Create a release to get a ready-made checklist.' : 'Released and rolled back items appear here.'}
          </Empty>
        </Card>
      )}
      {creating && <NewRelease onClose={() => setCreating(false)} />}
    </>
  )
}
