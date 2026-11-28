import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { addCheck, changeCheck, removeCheck, sprintChecklist } from '../lib/sprints.js'
import { progressOf, uid } from '../lib/model.js'
import { go } from '../lib/browser.js'
import { Badge, Card, Progress } from './ui.jsx'

export function SprintChecklist({ sprint }) {
  const { state, setState } = useApp()
  const [text, setText] = useState('')
  const [everySprint, setEverySprint] = useState(false)
  const closed = sprint.status === 'closed'
  const items = sprintChecklist(state, sprint)
  const progress = progressOf(items)
  const add = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    const item = { id: uid(), text: text.trim() }
    setState((s) => addCheck(s, sprint.id, item, everySprint))
    setText('')
    setEverySprint(false)
  }

  return (
    <div className="phase">
      <div className="between muted">
        <span>
          {progress.done}/{progress.total} checked
        </span>
        {!closed && (
          <button className="link" onClick={() => go('settings')}>
            Edit common items
          </button>
        )}
      </div>
      <Progress value={progress.pct} />
      <ul>
        {items.map((c) => (
          <li key={c.id} className={c.done ? 'done' : ''}>
            <input
              type="checkbox"
              checked={c.done}
              disabled={closed}
              aria-label={c.text}
              onChange={() => setState((s) => changeCheck(s, sprint.id, c.id, { done: !c.done }))}
            />
            {c.common || closed ? (
              <span className="check-text">{c.text}</span>
            ) : (
              <input
                className="bare"
                value={c.text}
                aria-label="Checklist item"
                onChange={(e) => setState((s) => changeCheck(s, sprint.id, c.id, { text: e.target.value }))}
              />
            )}
            {c.common && <Badge>Every sprint</Badge>}
            {!c.common && !closed && (
              <button
                className="icon-btn"
                aria-label={`Remove ${c.text}`}
                onClick={() => setState((s) => removeCheck(s, sprint.id, c.id))}
              >
                <X size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!items.length && <p className="muted">No checklist items.</p>}
      {!closed && (
        <form onSubmit={add}>
          <div className="add-item">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Add a check, e.g. Check the new screen UI"
              aria-label="New checklist item"
            />
            <button className="icon-btn" aria-label="Add checklist item">
              <Plus size={16} />
            </button>
          </div>
          <label className="switch muted">
            <input type="checkbox" checked={everySprint} onChange={(e) => setEverySprint(e.target.checked)} />
            Add to every sprint
          </label>
        </form>
      )}
    </div>
  )
}

/** The items that every sprint starts with. */
export function CommonChecks() {
  const { state, setState, remove } = useApp()
  const [text, setText] = useState('')
  const change = (id, value) =>
    setState((s) => ({ ...s, commonChecks: s.commonChecks.map((c) => (c.id === id ? { ...c, text: value } : c)) }))
  const add = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    const item = { id: uid(), text: text.trim() }
    setState((s) => ({ ...s, commonChecks: [...s.commonChecks, item] }))
    setText('')
  }

  return (
    <Card title="Sprint checklist: every sprint">
      {state.commonChecks.map((c) => (
        <div className="subtask" key={c.id}>
          <input value={c.text} onChange={(e) => change(c.id, e.target.value)} aria-label="Common checklist item" />
          <button className="icon-btn" aria-label={`Remove ${c.text}`} onClick={() => remove('commonChecks', c.id, 'Item')}>
            <X size={15} />
          </button>
        </div>
      ))}
      <form className="template-head" onSubmit={add}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. All test cases passed"
          aria-label="New common item"
        />
        <button className="btn">Add</button>
      </form>
      <p className="muted">
        These appear in all active and planned sprints. Closed sprints keep the list they had. Add one-off checks on the
        sprint itself.
      </p>
    </Card>
  )
}
