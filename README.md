# Daily Work

A personal work dashboard (installable PWA) for a team lead: tasks, release plans, release checklists and status reports.

## Features

- **Dashboard**: today's focus, overdue and blocked work, upcoming releases, team workload, recent activity
- **Sprints**: every task belongs to a sprint with a start and end date. One sprint is active at a time. Closing it marks unfinished tasks done, keeps them in that sprint as a read-only record, and moves repeating tasks to the next sprint
- **Checklists**: common checks that every sprint has (edit them in Settings), extra checks for a single sprint, and a checklist inside each task
- **Tasks**: list and drag-and-drop board, priorities, due dates, assignees, tags, task checklists, repeating tasks, filters, CSV export
- **Quick add**: `Fix login !high @name #tag due:fri` (also `due:today`, `due:tomorrow`, `due:2026-12-31`)
- **Releases**: owner, project, risk, scope, rollback plan, phased checklist, linked tasks, release notes, duplicate
- **Comments**: dated updates on any task, added straight from the task row
- **Calendar**: click a date to open a read-only popup with that day's comments grouped by task and the tasks completed, plus due dates and release dates
- **Reminders**: one-off and repeating reminders, task reminders (`remind:4pm` in quick add), release date alerts, a daily summary, snooze and calendar (.ics) export. Notifications appear only while the app is open
- **Reports**: daily standup and weekly report, ready to copy
- **Notes**, checklist templates, light and dark themes, search with `Ctrl+K`, new task with `N`

Data is stored in the browser (localStorage). It is not synced between devices: use Settings to download and restore backups.

## Run locally

```
npm install
npm run dev        # http://localhost:5173
npm test
```

Production build (needed to try install and offline use):

```
npm run build
npm run preview    # http://localhost:4173
```

## Deploy

Import the GitHub repo in Vercel (auto-detects Vite). Every push to `main` redeploys.
