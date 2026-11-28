import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckSquare,
  FileBarChart,
  Flag,
  LayoutDashboard,
  MoreHorizontal,
  Moon,
  Plus,
  Rocket,
  Search,
  Settings as Cog,
  StickyNote,
  Sun,
} from 'lucide-react'
import { useApp } from './lib/store.jsx'
import { newTask } from './lib/model.js'
import { today } from './lib/date.js'
import { go } from './lib/browser.js'
import { ConfirmDialog, Modal, Toasts } from './components/ui.jsx'
import { TaskModal } from './components/tasks.jsx'
import CommandPalette from './components/CommandPalette.jsx'
import Dashboard from './views/Dashboard.jsx'
import Tasks from './views/Tasks.jsx'
import Releases from './views/Releases.jsx'
import ReleaseDetail from './views/ReleaseDetail.jsx'
import Calendar from './views/Calendar.jsx'
import Standup from './views/Standup.jsx'
import Notes from './views/Notes.jsx'
import Reminders from './views/Reminders.jsx'
import Sprints from './views/Sprints.jsx'
import { useReminders } from './lib/useReminders.js'
import Settings from './views/Settings.jsx'

const PAGES = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'sprints', label: 'Sprints', icon: Flag },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  // The first four pages are the tabs of the phone's bottom bar; the rest are under More.
  { id: 'releases', label: 'Releases', icon: Rocket },
  { id: 'reminders', label: 'Reminders', icon: Bell },
  { id: 'standup', label: 'Reports', icon: FileBarChart },
  { id: 'notes', label: 'Notes', icon: StickyNote },
  { id: 'settings', label: 'Settings', icon: Cog },
]

const readRoute = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)

function useRoute() {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const onChange = () => {
      setRoute(readRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

function useTheme(theme) {
  const query = '(prefers-color-scheme: dark)'
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const onChange = () => setSystemDark(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f172a' : '#4f46e5')
  }, [dark])
  return dark
}

function useInstall() {
  const [prompt, setPrompt] = useState(null)
  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault()
      setPrompt(e)
    }
    const onInstalled = () => setPrompt(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  return prompt
    ? async () => {
        await prompt.prompt()
        setPrompt(null)
      }
    : null
}

// Re-render when the date changes, so "today" stays right in an app left open overnight.
function useToday() {
  const [day, setDay] = useState(today)
  useEffect(() => {
    const check = () => setDay(today())
    const timer = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return day
}

export default function App() {
  const { state, setState, editTask, saveError } = useApp()
  const route = useRoute()
  const dark = useTheme(state.settings.theme)
  const install = useInstall()
  const day = useToday()
  const alerts = useReminders()
  const [search, setSearch] = useState(false)
  const [more, setMore] = useState(false)
  const page = PAGES.some((p) => p.id === route[0]) ? route[0] : 'dashboard'
  const params = route.slice(1)
  const overdue = state.tasks.filter((t) => t.status !== 'done' && t.due && t.due < day).length

  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
      const dialogOpen = !!document.querySelector('.modal')
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!dialogOpen) setSearch(true)
      } else if (e.key.toLowerCase() === 'n' && !typing && !dialogOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        editTask(newTask())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editTask])

  const toggleTheme = () =>
    setState((s) => ({ ...s, settings: { ...s.settings, theme: dark ? 'light' : 'dark' } }))

  const navButton = (p) => (
    <button
      key={p.id}
      className={page === p.id ? 'nav-item on' : 'nav-item'}
      onClick={() => {
        setMore(false)
        go(p.id)
      }}
      aria-current={page === p.id ? 'page' : undefined}
    >
      <p.icon size={18} />
      <span>{p.label}</span>
      {p.id === 'tasks' && !!overdue && <em title={`${overdue} overdue`}>{overdue}</em>}
      {p.id === 'reminders' && !!alerts.length && <em title={`${alerts.length} due`}>{alerts.length}</em>}
    </button>
  )

  const views = {
    dashboard: <Dashboard alerts={alerts} />,
    reminders: <Reminders alerts={alerts} />,
    sprints: <Sprints id={params[0]} />,
    tasks: <Tasks key={params.join('/')} params={params} />,
    releases: params[0] ? <ReleaseDetail key={params[0]} id={params[0]} /> : <Releases />,
    calendar: <Calendar />,
    standup: <Standup />,
    notes: <Notes id={params[0]} />,
    settings: <Settings install={install} />,
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src="/icon.svg" alt="" width="30" height="30" />
          <strong>Daily Work</strong>
        </div>
        <nav>{PAGES.map(navButton)}</nav>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="brand narrow-only">
            <img src="/icon.svg" alt="" width="28" height="28" />
          </div>
          <button className="search-btn" onClick={() => setSearch(true)}>
            <Search size={16} />
            <span>Search…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <button
            className="icon-btn bordered bell"
            onClick={() => go('reminders')}
            aria-label={alerts.length ? `Reminders, ${alerts.length} due` : 'Open reminders'}
          >
            <Bell size={17} />
            {!!alerts.length && <em>{alerts.length}</em>}
          </button>
          <button className="icon-btn bordered" onClick={toggleTheme} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button className="btn" onClick={() => editTask(newTask())}>
            <Plus size={16} /> <span className="wide-only">New task</span>
          </button>
        </header>
        <main>
          {saveError && (
            <div className="banner">
              <AlertTriangle size={16} />
              <span>Changes cannot be saved in this browser. Download a backup from Settings before closing.</span>
            </div>
          )}
          {views[page]}
        </main>
      </div>

      <nav className="bottom-nav">
        {PAGES.slice(0, 4).map(navButton)}
        <button className={PAGES.slice(4).some((p) => p.id === page) ? 'nav-item on' : 'nav-item'} onClick={() => setMore(true)}>
          <MoreHorizontal size={18} />
          <span>More</span>
        </button>
      </nav>

      {more && (
        <Modal title="More" onClose={() => setMore(false)} size="small">
          <div className="more-list">{PAGES.slice(4).map(navButton)}</div>
        </Modal>
      )}
      {search && <CommandPalette pages={PAGES} onClose={() => setSearch(false)} />}
      <TaskModal />
      <ConfirmDialog />
      <Toasts />
    </div>
  )
}
