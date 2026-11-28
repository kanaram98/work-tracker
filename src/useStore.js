import { useEffect, useState } from 'react'

const KEY = 'daily-work-v1'

export const DEFAULT_CHECKLIST = [
  'Code freeze done',
  'All PRs merged',
  'Regression tests passed',
  'Release notes written',
  'Version bumped / tagged',
  'Stakeholders informed',
  'Deployed to production',
  'Smoke test after deploy',
  'Rollback plan ready',
]

const initial = { todos: [], releases: [], template: DEFAULT_CHECKLIST }

export const uid = () => Math.random().toString(36).slice(2, 10)

function load() {
  try {
    return { ...initial, ...JSON.parse(localStorage.getItem(KEY)) }
  } catch {
    return initial
  }
}

export function useStore() {
  const [state, setState] = useState(load)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {}
  }, [state])
  return [state, setState]
}
