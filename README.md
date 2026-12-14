# Recall

A quiet place to keep the snippets, links, and thoughts worth keeping — and, soon,
to ask for them back in plain language.

Recall is a work in progress. The notes library is complete and usable today.
**Ask-your-notes** — semantic search that answers questions and cites the exact
note behind each answer — is the next milestone.

## What works today

- Write and edit a note with a title and body.
- Browse notes newest-first in a library.
- Search across titles and content.
- Copy, share (Web Share with a clipboard fallback), and delete.
- Light and dark themes that follow your OS setting.
- Everything persists in `localStorage` — no account, no server, nothing leaves
  the browser.

## Stack

- React 19 + Vite 8
- Redux Toolkit
- React Router 7
- Tailwind CSS v4, with design tokens in `src/index.css`
- Instrument Serif / Instrument Sans

## Run it

```bash
npm install
npm run dev
```

Open the URL Vite prints. Other scripts:

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npm run lint` | ESLint (flat config) |

## Project structure

```text
src/
  App.jsx                routes
  components/
    Layout.jsx           nav, main column, footer
    NavBar.jsx           wordmark + navigation
    Home.jsx             note editor (create + edit)
    Paste.jsx            library list, search, actions
    ViewPaste.jsx        single note view
  redux/pasteSlice.js    state + localStorage writes
  index.css              design tokens and component classes
  utils/formatDate.js
```

## Roadmap

- [x] Notes library: create, edit, search, copy, share, delete
- [x] Rename from Paste Notes to Recall
- [ ] Ask-your-notes: semantic search with citations
- [ ] Streaming answers, token/latency logging, model fallback
- [ ] Eval harness with recorded fixtures
- [ ] Tests + CI
- [ ] Public demo

## Data and privacy

Notes live in `localStorage` under the `pastes` key. The key keeps its original
name on purpose, so notes saved before the rename survive. Clearing site data
deletes them.
