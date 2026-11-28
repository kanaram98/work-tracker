import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { useApp } from '../lib/store.jsx'
import { fmtDate, toISO } from '../lib/date.js'
import { addComment, commentTime, editComment, removeComment, restoreComment } from '../lib/comments.js'
import { isLocked } from '../lib/sprints.js'

const submitOnEnter = (submit, cancel) => (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
    e.preventDefault()
    submit()
  } else if (e.key === 'Escape' && cancel) {
    e.stopPropagation()
    cancel()
  }
}

function Comment({ task, comment, locked }) {
  const { setState, toast } = useApp()
  const [text, setText] = useState(null) // null unless being edited
  const save = () => {
    if (!text.trim()) return
    if (text.trim() !== comment.text) setState((s) => editComment(s, task.id, comment.id, text))
    setText(null)
  }
  const remove = () => {
    const index = task.comments.findIndex((c) => c.id === comment.id)
    setState((s) => removeComment(s, task.id, comment.id))
    toast('Comment deleted', { label: 'Undo', run: () => setState((s) => restoreComment(s, task.id, comment, index)) })
  }
  const editedOn = comment.editedAt && toISO(new Date(comment.editedAt))

  return (
    <div className="comment">
      <div className="comment-head">
        <small>
          {fmtDate(comment.date)}, {commentTime(comment)}
          {editedOn && ' · edited'}
        </small>
        {!locked && text === null && (
          <span>
            <button type="button" className="icon-btn" aria-label="Edit comment" onClick={() => setText(comment.text)}>
              <Pencil size={13} />
            </button>
            <button type="button" className="icon-btn" aria-label="Delete comment" onClick={remove}>
              <Trash2 size={13} />
            </button>
          </span>
        )}
      </div>
      {text === null ? (
        <div className="comment-text">{comment.text}</div>
      ) : (
        <>
          <textarea
            rows={2}
            value={text}
            autoFocus
            aria-label="Edit comment text"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={submitOnEnter(save, () => setText(null))}
          />
          <div className="actions">
            <button type="button" className="btn small" onClick={save}>
              Save comment
            </button>
            <button type="button" className="btn small ghost" onClick={() => setText(null)}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  )
}

/**
 * A task's comments and the box to add one. Used inside other forms, so it has no form of its own.
 * Pass `draft` and `setDraft` to keep hold of text that has not been posted yet.
 */
export function Comments({ taskId, draft, setDraft, autoFocus }) {
  const { state, setState } = useApp()
  const own = useState('')
  const [text, setText] = setDraft ? [draft, setDraft] : own
  const task = state.tasks.find((t) => t.id === taskId)
  if (!task) return null
  const locked = isLocked(state, task)
  const post = () => {
    if (!text.trim()) return
    setState((s) => addComment(s, task.id, text))
    setText('')
  }

  return (
    <div className="comments">
      {locked ? (
        !task.comments.length && <small>No comments.</small>
      ) : (
        <div className="comment-add">
          <textarea
            rows={2}
            value={text}
            autoFocus={autoFocus}
            aria-label={`New comment on ${task.title}`}
            placeholder="What did you do? Press Enter to add, Shift+Enter for a new line"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={submitOnEnter(post)}
          />
          <button type="button" className="btn small" onClick={post} disabled={!text.trim()}>
            Comment
          </button>
        </div>
      )}
      {/* Saved oldest first; shown latest first, right under the box where they are typed. */}
      {[...task.comments].reverse().map((c) => (
        <Comment key={c.id} task={task} comment={c} locked={locked} />
      ))}
    </div>
  )
}
