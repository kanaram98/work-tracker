import { useState } from 'react'
import { Copy, Download, RotateCcw } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { today } from '../lib/date.js'
import { standupText, weeklyText } from '../lib/model.js'
import { copyText, download } from '../lib/browser.js'
import { Card, PageHeader } from '../components/ui.jsx'

export default function Standup() {
  const { state, toast } = useApp()
  const [type, setType] = useState('daily')
  const [assignee, setAssignee] = useState('')
  const [draft, setDraft] = useState(null) // null until the text is edited by hand
  const generated = (type === 'daily' ? standupText : weeklyText)(state, { assignee })
  const text = draft ?? generated

  const pick = (fn) => (value) => {
    fn(value)
    setDraft(null)
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="Standup and weekly updates written from your tasks">
        <div className="segmented">
          <button className={type === 'daily' ? 'on' : ''} onClick={() => pick(setType)('daily')}>
            Daily standup
          </button>
          <button className={type === 'weekly' ? 'on' : ''} onClick={() => pick(setType)('weekly')}>
            Weekly report
          </button>
        </div>
        <select value={assignee} onChange={(e) => pick(setAssignee)(e.target.value)} aria-label="Person">
          <option value="">Whole team</option>
          {state.members.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </PageHeader>

      <Card>
        <textarea className="mono report" value={text} onChange={(e) => setDraft(e.target.value)} aria-label="Report text" />
        <div className="modal-foot">
          {draft !== null && (
            <button className="btn ghost push-left" onClick={() => setDraft(null)}>
              <RotateCcw size={15} /> Discard edits
            </button>
          )}
          <button className="btn ghost" onClick={() => download(`${type}-${today()}.md`, text, 'text/markdown')}>
            <Download size={15} /> Download
          </button>
          <button className="btn" onClick={async () => toast((await copyText(text)) ? 'Copied to clipboard' : 'Could not copy. Select the text and copy it.')}>
            <Copy size={15} /> Copy
          </button>
        </div>
      </Card>
    </>
  )
}
