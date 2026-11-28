import { useState } from 'react'
import { useStore, uid } from './useStore.js'

const today = () => new Date().toISOString().slice(0, 10)
const PRIORITIES = ['high', 'medium', 'low']
const STATUSES = ['planned', 'in progress', 'released']

function Todos({ state, setState }) {
  const [text, setText] = useState('')
  const [priority, setPriority] = useState('medium')
  const [due, setDue] = useState('')
  const [filter, setFilter] = useState('open')

  const update = (fn) => setState((s) => ({ ...s, todos: fn(s.todos) }))
  const add = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    update((t) => [{ id: uid(), text: text.trim(), priority, due, done: false }, ...t])
    setText('')
    setDue('')
  }
  const shown = state.todos
    .filter((t) => (filter === 'all' ? true : filter === 'open' ? !t.done : t.done))
    .sort(
      (a, b) =>
        PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) ||
        (a.due || '9').localeCompare(b.due || '9')
    )

  return (
    <section>
      <form className="row add" onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="New todo…" />
        <select value={priority} onChange={(e) => setPriority(e.target.value)}>
          {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
        </select>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <button>Add</button>
      </form>
      <div className="chips">
        {['open', 'done', 'all'].map((f) => (
          <button key={f} className={filter === f ? 'chip on' : 'chip'} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      <ul className="list">
        {shown.map((t) => (
          <li key={t.id} className={t.done ? 'done' : ''}>
            <input
              type="checkbox"
              checked={t.done}
              onChange={() => update((ts) => ts.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
            />
            <span className="grow">{t.text}</span>
            <span className={`tag ${t.priority}`}>{t.priority}</span>
            {t.due && <span className={`due ${!t.done && t.due < today() ? 'late' : ''}`}>{t.due}</span>}
            <button className="x" onClick={() => update((ts) => ts.filter((x) => x.id !== t.id))}>✕</button>
          </li>
        ))}
        {!shown.length && <li className="empty">Nothing here.</li>}
      </ul>
    </section>
  )
}

function Release({ r, patch, remove }) {
  const [item, setItem] = useState('')
  const [open, setOpen] = useState(false)
  const done = r.checklist.filter((c) => c.done).length
  const pct = r.checklist.length ? Math.round((done / r.checklist.length) * 100) : 0
  const setList = (fn) => patch({ checklist: fn(r.checklist) })

  return (
    <div className="card">
      <div className="row" onClick={() => setOpen(!open)} style={{ cursor: 'pointer' }}>
        <strong className="grow">{r.name}</strong>
        <span className="due">{r.date}</span>
        <span className={`tag s-${r.status.replace(' ', '')}`}>{r.status}</span>
      </div>
      <div className="bar"><div style={{ width: pct + '%' }} /></div>
      <small>{done}/{r.checklist.length} checklist items ({pct}%)</small>
      {open && (
        <>
          <div className="row">
            <select value={r.status} onChange={(e) => patch({ status: e.target.value })}>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <input type="date" value={r.date} onChange={(e) => patch({ date: e.target.value })} />
            <button className="danger" onClick={() => confirm('Delete this release?') && remove()}>Delete</button>
          </div>
          <textarea
            placeholder="Plan / scope / notes…"
            value={r.notes}
            onChange={(e) => patch({ notes: e.target.value })}
          />
          <ul className="list">
            {r.checklist.map((c) => (
              <li key={c.id} className={c.done ? 'done' : ''}>
                <input
                  type="checkbox"
                  checked={c.done}
                  onChange={() => setList((l) => l.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))}
                />
                <span className="grow">{c.text}</span>
                <button className="x" onClick={() => setList((l) => l.filter((x) => x.id !== c.id))}>✕</button>
              </li>
            ))}
          </ul>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              if (!item.trim()) return
              setList((l) => [...l, { id: uid(), text: item.trim(), done: false }])
              setItem('')
            }}
          >
            <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Add checklist item…" />
            <button>Add</button>
          </form>
        </>
      )}
    </div>
  )
}

function Releases({ state, setState }) {
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const add = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    const rel = {
      id: uid(), name: name.trim(), date, status: 'planned', notes: '',
      checklist: state.template.map((text) => ({ id: uid(), text, done: false })),
    }
    setState((s) => ({ ...s, releases: [rel, ...s.releases] }))
    setName(''); setDate('')
  }
  const patch = (id) => (p) =>
    setState((s) => ({ ...s, releases: s.releases.map((r) => (r.id === id ? { ...r, ...p } : r)) }))
  const remove = (id) => () =>
    setState((s) => ({ ...s, releases: s.releases.filter((r) => r.id !== id) }))

  return (
    <section>
      <form className="row add" onSubmit={add}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Release name, e.g. v2.4.0" />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button>New release</button>
      </form>
      {state.releases.map((r) => <Release key={r.id} r={r} patch={patch(r.id)} remove={remove(r.id)} />)}
      {!state.releases.length && <p className="empty">No releases yet. New ones start with your default checklist.</p>}
    </section>
  )
}

function Settings({ state, setState }) {
  const [text, setText] = useState(state.template.join('\n'))
  const saveTemplate = () =>
    setState((s) => ({ ...s, template: text.split('\n').map((l) => l.trim()).filter(Boolean) }))
  const exportData = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }))
    a.download = `daily-work-${today()}.json`
    a.click()
  }
  const importData = (e) => {
    const f = e.target.files[0]
    if (!f) return
    f.text().then((t) => {
      try { setState((s) => ({ ...s, ...JSON.parse(t) })) } catch { alert('Invalid file') }
    })
  }
  return (
    <section>
      <h3>Default release checklist</h3>
      <small>One item per line. Used for every new release.</small>
      <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} />
      <button onClick={saveTemplate}>Save checklist</button>
      <h3>Backup</h3>
      <small>Data lives in this browser only. Export regularly or to move between devices.</small>
      <div className="row">
        <button onClick={exportData}>Export JSON</button>
        <label className="btn">Import JSON<input type="file" accept="application/json" hidden onChange={importData} /></label>
      </div>
    </section>
  )
}

export default function App() {
  const [state, setState] = useStore()
  const [tab, setTab] = useState('todos')
  const tabs = { todos: Todos, releases: Releases, settings: Settings }
  const View = tabs[tab]
  return (
    <div className="app">
      <header><h1>Daily Work</h1></header>
      <nav>
        {Object.keys(tabs).map((t) => (
          <button key={t} className={tab === t ? 'tab on' : 'tab'} onClick={() => setTab(t)}>{t}</button>
        ))}
      </nav>
      <View state={state} setState={setState} />
    </div>
  )
}
