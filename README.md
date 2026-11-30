# Nirvana Stays

The Nirvana Stays command center: an internal property management system for the team (marketing, operations, CEOs). There is no customer-facing page here; the guest site lives on Webflow at nirvanastays.com.

## Getting started

```bash
npm install
npm run dev
```

The dev server runs at http://localhost:3000.

- http://localhost:3000/ goes straight to the command center (PMS) at /pms. Dev accounts `sean` (marketing), `kim` (operations), `yash` and `khush` (CEO), all `password123`; the login page has one-click buttons for them.

The PMS design direction lives in [DESIGN.md](DESIGN.md). The module spec is in `docs/`.

## Scripts

| Command           | Description                       |
| ----------------- | --------------------------------- |
| `npm run dev`     | Start the site (Vite, port 3000) and the Node API together, one terminal. Ctrl+C stops both. |
| `npm run dev:web` | The site alone, without the API |
| `npm run api`     | Start the Node API (newsletter summarizer, caption rewrite, Cloudinary media library, auto-poster scheduler, Hospitable and Klaviyo snapshots; port 8787; reads `.env`). Needs `ANTHROPIC_API_KEY` or `ant auth login`; platform tokens optional; see `.env.example` |
| `node --env-file-if-exists=.env server/hospitable-probe.mjs` | Print what the Hospitable account looks like (properties, reservation shape); never prints the token |
| `npm run threads:token` | One-time Threads login: prints the two `.env` lines the auto-poster needs (`THREADS_APP_ID`/`THREADS_APP_SECRET` first) |
| `npm run build`   | Production build into `dist/`     |
| `npm run preview` | Preview the production build      |
| `npm run lint`    | Run ESLint                        |

## Project structure

```
nirvanastays/
├── public/                 # Static assets served as-is
├── src/
│   ├── components/         # ProtectedRoute + pms/ (Panel, Icon, StatusStrip, MiniCalendar, LiveBookings, DevSwitch)
│   ├── context/            # React Context providers (global state)
│   ├── data/               # Sample data + Firestore stores (socialStore, taskStore, leadStore, chatStore)
│   ├── hooks/              # Custom hooks
│   ├── pages/pms/          # Route-level PMS pages
│   ├── services/           # Node API clients (hospitable, media, publish, rewrite, summarize), firebase, auth
│   ├── utils/              # Pure helper functions
│   ├── App.jsx             # Routes (/ redirects to /pms)
│   ├── index.css           # Global styles & CSS variables
│   └── main.jsx            # Entry point
├── index.html
├── package.json
└── vite.config.js
```
