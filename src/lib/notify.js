import { go } from './browser.js'

export const permission = () => ('Notification' in window ? Notification.permission : 'unsupported')

export async function notify(title, tag) {
  if (permission() !== 'granted') return false
  const options = { body: 'Daily Work reminder', tag, icon: '/icon-192.png' }
  try {
    // Phones only allow notifications through the service worker (present in the built app).
    const worker = await navigator.serviceWorker?.getRegistration()
    if (worker?.active) {
      await worker.showNotification(title, options)
    } else {
      const n = new Notification(title, options)
      n.onclick = () => {
        window.focus()
        go('reminders')
        n.close()
      }
    }
    return true
  } catch {
    return false
  }
}
