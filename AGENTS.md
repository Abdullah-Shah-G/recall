# AGENTS.md

Recall — single-page notes app that answers questions from your notes: React 19 + Vite 8, plain JavaScript, no backend, no tests. Notes live in `localStorage`; embeddings and the vector index live in IndexedDB; answers come from a user-supplied OpenAI-compatible endpoint. `README.md` is the project documentation; keep it current as features land.

Next up: retry/fallback, evals, tests, CI, deploy. See the README roadmap and the root `TODO.md`.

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
- `src/App.jsx` defines `createBrowserRouter` with one `Layout` route: index = `Home` (create/edit), `pastes` = `Paste` library, `pastes/:id` = `ViewPaste`, `ask` = `Ask`, `settings` = `Settings`. Unknown paths redirect to `/`.
- `Layout.jsx` owns the sticky `NavBar`, main width, footer, and the page animation keyed by pathname.
- Edit flow: links go to `/?pasteId=<id>`. `Home` reads the query param and renders an `Editor` keyed by paste id, so switching between new/editing resets local state without effects.
- State: `src/redux/pasteSlice.js` (exposed as `paste`) holds the notes; `src/redux/aiSlice.js` (exposed as `ai`) holds `{ apiKey, baseUrl, model }`. Selectors use `state.paste.pastes` and `state.ai`.
- Every paste mutation writes `localStorage["pastes"]` itself and fires its toast. `aiSlice` writes `localStorage["recall.ai.settings"]` the same way. There is no redux-persist, middleware, or thunk — keep that pattern for new mutations.
- Storage order is oldest-first (appended); `Paste.jsx` reverses it so the UI shows newest first.
- Paste shape: `{ _id, title, content, createdAt }`. IDs come from `Date.now().toString(36)`; editing preserves `createdAt`; dates render through `src/utils/formatDate.js`.
- No icon dependency; the current UI uses text controls only. The old `icons.jsx` set was removed in `6ec450b`.
- Library Share uses Web Share when available and falls back to copying the link; delete uses `window.confirm`.

## AI layer

- Everything lives in `src/ai/`. Keep the modules small and single-purpose; the flow is `indexer` (chunk → embed → store) → `retrieval` (rank) → `prompt` (messages) → `chat` (stream).
- Embeddings run in `src/ai/embedder.worker.js` via `new Worker(new URL(...), { type: "module" })`; `vite.config.js` sets `worker: { format: "es" }` because transformers.js is ESM. Don't move embedding work onto the main thread.
- `embeddings.js` is the only module that talks to the worker. `indexer.js` is the only module that writes the index.
- Indexing is incremental by content hash (`hashNote` includes the model id, so switching models re-embeds). `syncIndex` dedupes concurrent runs and returns the active promise; `rebuildIndex` clears first. Both are safe to call from components.
- Indexing starts when `Ask` or `Settings` mounts, not at app boot — the model download is ~23 MB and shouldn't happen on a first visit to the library.
- In `saveNoteChunks`, delete the note's old chunks from the cursor's completion callback *before* putting new ones. Queueing puts alongside the cursor deletes erases them.
- Stay within the free query budget: one chunk per note in results, a relevance floor so unrelated questions return nothing, and `max_tokens: 1024`.
- `chat.js` error codes are prefix-based (`MISSING_KEY:`, `AUTH:`, `RATE:`, `NETWORK:`, `PROVIDER:`) and `describeAiError` turns them into copy. Keep that contract when adding failure paths.
- Reasoning models (`gpt-oss-*`) get `reasoning_effort: "low"` so the answer isn't squeezed out by thinking tokens.

## Conventions

- UI copy is sentence case and action-matched: the button "Save note" produces "Note saved". Keep new strings consistent.
- The interface says **note**; the routes (`/pastes`), the storage key (`pastes`), the `pasteId` query param, and the slice/component names still say paste. That split is deliberate — don't rename the persistent identifiers without a migration.
- Empty and error states should offer a next action, not just a message.
- Icon-only buttons need both `aria-label` and `title`; search uses an sr-only label. Global `:focus-visible` styling is defined in `index.css`.
