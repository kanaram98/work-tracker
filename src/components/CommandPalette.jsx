import { useState } from 'react'
import { CheckSquare, CornerDownLeft, Rocket, StickyNote, Zap } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { go } from '../lib/browser.js'
import { newTask } from '../lib/model.js'
import { Modal } from './ui.jsx'

export default function CommandPalette({ pages, onClose }) {
  const { state, editTask } = useApp()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const q = query.trim().toLowerCase()
  const match = (...texts) => !q || texts.join(' ').toLowerCase().includes(q)

  const results = [
    { key: 'new', icon: Zap, label: q ? `Create task "${query.trim()}"` : 'Create a new task', run: () => editTask(newTask({ title: query.trim() })) },
    ...pages.filter((p) => match(p.label)).map((p) => ({ key: p.id, icon: p.icon, label: `Go to ${p.label}`, run: () => go(p.id) })),
    ...(q
      ? [
          ...state.tasks
            .filter((t) => match(t.title, t.notes, t.assignee, t.tags.join(' ')))
            .map((t) => ({ key: t.id, icon: CheckSquare, label: t.title, hint: 'Task', run: () => editTask(t) })),
          ...state.releases
            .filter((r) => match(r.name, r.project, r.owner, r.scope))
            .map((r) => ({ key: r.id, icon: Rocket, label: r.name, hint: 'Release', run: () => go(`releases/${r.id}`) })),
          ...state.notes
            .filter((n) => match(n.title, n.body))
            .map((n) => ({ key: n.id, icon: StickyNote, label: n.title || 'Untitled note', hint: 'Note', run: () => go(`notes/${n.id}`) })),
        ]
      : []),
  ].slice(0, 12)
  // With a search term, a matching item is a better default than "create".
  const selected = Math.min(active, results.length - 1)

  const run = (r) => {
    onClose()
    // Let this dialog hand focus back before the next one takes it.
    setTimeout(r.run, 0)
  }
  const onKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((selected + step + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      run(results[selected])
    }
  }

  return (
    <Modal title="Search" onClose={onClose}>
      <input
        className="search-input"
        autoFocus
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(e.target.value.trim() ? 1 : 0)
        }}
        onKeyDown={onKey}
        placeholder="Search tasks, releases and notes…"
      />
      <ul className="results">
        {results.map((r, i) => (
          <li key={r.key}>
            <button className={i === selected ? 'on' : ''} onClick={() => run(r)} onMouseEnter={() => setActive(i)}>
              <r.icon size={16} />
              <span>{r.label}</span>
              {r.hint && <small>{r.hint}</small>}
              {i === selected && <CornerDownLeft size={14} />}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
