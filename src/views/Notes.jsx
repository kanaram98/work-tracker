import { useState } from 'react'
import { ArrowLeft, Pin, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { uid } from '../lib/model.js'
import { go } from '../lib/browser.js'
import { Card, Empty, PageHeader } from '../components/ui.jsx'

export default function Notes({ id }) {
  const { state, setState, remove } = useApp()
  const [query, setQuery] = useState('')
  const note = state.notes.find((n) => n.id === id)
  const q = query.trim().toLowerCase()
  const shown = state.notes
    .filter((n) => !q || `${n.title} ${n.body}`.toLowerCase().includes(q))
    .sort((a, b) => b.pinned - a.pinned || b.updatedAt.localeCompare(a.updatedAt))

  const create = () => {
    const n = { id: uid(), title: '', body: '', pinned: false, updatedAt: new Date().toISOString() }
    setState((s) => ({ ...s, notes: [n, ...s.notes] }))
    setQuery('')
    go(`notes/${n.id}`)
  }
  const change = (fields) =>
    setState((s) => ({
      ...s,
      notes: s.notes.map((n) => (n.id === id ? { ...n, ...fields, updatedAt: new Date().toISOString() } : n)),
    }))

  return (
    <>
      <PageHeader title="Notes" subtitle="Meeting notes, decisions and reminders">
        <button className="btn" onClick={create}>
          <Plus size={16} /> New note
        </button>
      </PageHeader>
      <div className={note ? 'notes open' : 'notes'}>
        <Card className="note-list">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search notes…" aria-label="Search notes" />
          {shown.map((n) => (
            <button key={n.id} className={n.id === id ? 'note-item on' : 'note-item'} onClick={() => go(`notes/${n.id}`)}>
              <span className="between">
                <strong>{n.title || 'Untitled note'}</strong>
                {n.pinned && <Pin size={13} />}
              </span>
              <small>{n.body.slice(0, 80) || 'Empty'}</small>
            </button>
          ))}
          {!shown.length && <Empty title={q ? 'No matching notes' : 'No notes yet'} />}
        </Card>
        <Card className="note-editor">
          {note ? (
            <>
              <div className="between">
                <button className="link back narrow-only" onClick={() => go('notes')}>
                  <ArrowLeft size={15} /> Notes
                </button>
                <small>Saved automatically</small>
                <span className="actions">
                  <button className={note.pinned ? 'icon-btn on' : 'icon-btn'} onClick={() => change({ pinned: !note.pinned })} aria-label={note.pinned ? 'Unpin note' : 'Pin note'}>
                    <Pin size={16} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="Delete note"
                    onClick={() => {
                      remove('notes', note.id, 'Note')
                      go('notes')
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </span>
              </div>
              <input className="note-title" value={note.title} onChange={(e) => change({ title: e.target.value })} placeholder="Title" aria-label="Note title" />
              <textarea value={note.body} onChange={(e) => change({ body: e.target.value })} placeholder="Start writing…" aria-label="Note text" />
            </>
          ) : (
            <Empty icon={StickyNote} title="Select a note or create one" />
          )}
        </Card>
      </div>
    </>
  )
}
