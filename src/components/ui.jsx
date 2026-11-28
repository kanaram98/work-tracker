import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { useApp } from '../lib/store.jsx'

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}

export function Card({ title, action, children, className = '' }) {
  return (
    <div className={`card ${className}`}>
      {title && (
        <div className="card-head">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </div>
  )
}

export const Badge = ({ tone, children }) => <span className={`badge ${tone ?? ''}`}>{children}</span>

export const Progress = ({ value }) => (
  <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
    <div className={value === 100 ? 'full' : ''} style={{ width: `${value}%` }} />
  </div>
)

export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      {Icon && <Icon size={28} />}
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  )
}

export const Field = ({ label, wide, children }) => (
  <label className={wide ? 'field wide' : 'field'}>
    <span>{label}</span>
    {children}
  </label>
)

export const Options = ({ list }) =>
  list.map((o) => (
    <option key={o.id} value={o.id}>
      {o.label}
    </option>
  ))

export function Modal({ title, onClose, children, size = '' }) {
  const box = useRef(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const before = document.activeElement
    if (!box.current.contains(document.activeElement)) box.current.focus()
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      // Only the dialog on top reacts.
      const all = document.querySelectorAll('.modal')
      if (all[all.length - 1] === box.current) close.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      before?.focus?.()
    }
  }, [])

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${size}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function ConfirmDialog() {
  const { dialog, setDialog } = useApp()
  if (!dialog) return null
  const answer = (value) => {
    dialog.resolve(value)
    setDialog(null)
  }
  return (
    <Modal title={dialog.title} onClose={() => answer(false)} size="small">
      <p>{dialog.message}</p>
      <div className="modal-foot">
        <button className="btn ghost" onClick={() => answer(false)}>
          Cancel
        </button>
        <button className={dialog.danger ? 'btn danger' : 'btn'} onClick={() => answer(true)} autoFocus>
          {dialog.ok ?? 'Confirm'}
        </button>
      </div>
    </Modal>
  )
}

export function Toasts() {
  const { toasts, dismiss } = useApp()
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div className="toast" key={t.id}>
          <span>{t.text}</span>
          {t.action && (
            <button
              onClick={() => {
                t.action.run()
                dismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
