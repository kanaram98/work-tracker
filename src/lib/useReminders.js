import { useEffect, useState } from 'react'
import { useApp } from './store.jsx'
import { nowStamp } from './date.js'
import { dueAlerts } from './reminders.js'
import { go } from './browser.js'
import { notify } from './notify.js'

const SENT = 'daily-work-notified'

function readSent() {
  try {
    const list = JSON.parse(localStorage.getItem(SENT))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function useNow() {
  const [now, setNow] = useState(nowStamp)
  useEffect(() => {
    const tick = () => setNow(nowStamp())
    const timer = setInterval(tick, 10000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}

/** Returns the alerts that are due and announces each of them once. */
export function useReminders() {
  const { state, toast } = useApp()
  const now = useNow()
  const alerts = dueAlerts(state, now)
  const ids = alerts.map((a) => `${a.key}@${a.at}`).join('|')

  useEffect(() => {
    // Shared between tabs, so that only one of them announces a reminder.
    const sent = readSent()
    const fresh = alerts.filter((a) => !sent.includes(`${a.key}@${a.at}`))
    if (!fresh.length) return
    try {
      localStorage.setItem(SENT, JSON.stringify([...sent, ...fresh.map((a) => `${a.key}@${a.at}`)].slice(-200)))
    } catch {}
    // Several missed reminders arrive as one message.
    const messages =
      fresh.length > 3
        ? [{ title: `${fresh.length} reminders are due`, tag: 'many' }]
        : fresh.map((a) => ({ title: a.title, tag: a.key }))
    for (const m of messages) {
      notify(m.title, m.tag)
      toast(`Reminder: ${m.title}`, { label: 'View', run: () => go('reminders') })
    }
  }, [ids])

  useEffect(() => {
    document.title = alerts.length ? `(${alerts.length}) Daily Work` : 'Daily Work'
    // Count on the icon of the installed app, where the system supports it.
    if (alerts.length) navigator.setAppBadge?.(alerts.length).catch(() => {})
    else navigator.clearAppBadge?.().catch(() => {})
  }, [alerts.length])

  return alerts
}
