# AGENTS.md

Recall — single-page notes app: React 19 + Vite 8, plain JavaScript, no backend, no tests. All data lives in `localStorage`. `README.md` is the project documentation; keep it current as features land.

Planned next: semantic search and ask-your-notes with citations. See the README roadmap and the root `TODO.md`.

## Commands

- `npm run dev` — Vite dev server
- `npm run build` — production build (passes; outputs `dist/`)
- `npm run lint` — ESLint flat config (currently clean; run it before finishing)
- `npm run preview` — serve the built `dist/`
- No test script or test framework exists; don't invent one unless asked.

## Styling

- Tailwind v4 via `@tailwindcss/vite`, imported in `src/index.css`. There is no `tailwind.config.js` or PostCSS config — don't add v3-style config.
- `src/index.css` is the design system: semantic tokens (`--color-page`, `--color-surface`, `--color-ink`, `--color-muted`, `--color-line`, `--color-accent`, …) mapped through `@theme inline`, plus `.btn-*`, `.field`, `.sheet`, `.icon-btn`, and `.page-enter` component classes. Prefer those over raw hex values.
- Light and dark themes are CSS variables driven by `prefers-color-scheme`; there is no theme toggle.
- Instrument Serif (display) and Instrument Sans (UI) load from Google Fonts in `index.html`; the system serif/sans are the offline fallback.
- `src/App.css` is empty and unused.

## Architecture

- `src/main.jsx` mounts the Redux `Provider` and a themed `Toaster`.
- `src/App.jsx` defines `createBrowserRouter` with one `Layout` route: index = `Home` (create/edit), `pastes` = `Paste` library, `pastes/:id` = `ViewPaste`. Unknown paths redirect to `/`.
- `Layout.jsx` owns the sticky `NavBar`, main width, footer, and the page animation keyed by pathname.
- Edit flow: links go to `/?pasteId=<id>`. `Home` reads the query param and renders an `Editor` keyed by paste id, so switching between new/editing resets local state without effects.
- State: one slice in `src/redux/pasteSlice.js`, exposed as `paste` in the store. Selectors use `state.paste.pastes`.
- Every reducer mutation writes `localStorage["pastes"]` itself and fires its toast. There is no redux-persist, middleware, or thunk — keep that pattern for new mutations.
- Storage order is oldest-first (appended); `Paste.jsx` reverses it so the UI shows newest first.
- Paste shape: `{ _id, title, content, createdAt }`. IDs come from `Date.now().toString(36)`; editing preserves `createdAt`; dates render through `src/utils/formatDate.js`.
- No icon dependency; the current UI uses text controls only. The old `icons.jsx` set was removed in `6ec450b`.
- Library Share uses Web Share when available and falls back to copying the link; delete uses `window.confirm`.

## Conventions

- UI copy is sentence case and action-matched: the button "Save paste" produces "Paste saved". Keep new strings consistent.
- Empty and error states should offer a next action, not just a message.
- Icon-only buttons need both `aria-label` and `title`; search uses an sr-only label. Global `:focus-visible` styling is defined in `index.css`.
