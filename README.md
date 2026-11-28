# Daily Work

Personal PWA for todos, release plans and release checklists. Data is stored in the browser (localStorage); use Settings → Export JSON for backups.

## Run locally

```
npm install
npm run dev        # http://localhost:5173
```

Production build locally:

```
npm run build
npm run preview    # http://localhost:4173
```

## Deploy

Import the GitHub repo in Vercel (auto-detects Vite). Every push to `main` redeploys.
