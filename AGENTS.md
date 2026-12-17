# AGENTS.md

Recall — single-page notes app that searches notes normally or answers questions from them: React 19 + Vite 8, plain JavaScript, no backend. Notes live in `localStorage`; embeddings and the vector index live in IndexedDB; answers come from a user-supplied OpenAI-compatible endpoint. `README.md` is the project documentation; keep it current as features land.

Next up: pinning the repo (owner UI action) and keeping README in step. CI runs lint, tests, the eval and the build (`.github/workflows/ci.yml`); Pages deploys on every push to `main`. See the README roadmap and the root `TODO.md`.

## Commands

- `npm run dev` — Vite dev server
- `npm run build` — production build (passes; outputs `dist/`)
- `npm run lint` — ESLint flat config (currently clean; run it before finishing)
- `npm run preview` — serve the built `dist/`
- `npm run test` — Vitest in the node environment; tests sit beside the modules as `*.test.js`
- `npm run eval` — retrieval eval over `evals/cases.json`; no API key, exits non-zero on a miss
- There are no component or DOM tests; don't add a jsdom setup unless asked.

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
- The model is `Xenova/bge-small-en-v1.5` with its query instruction (`EMBEDDING_QUERY_PREFIX`) applied to questions only, never to notes. Changing the model changes `hashNote`, so the index rebuilds itself.
- `RELEVANCE_FLOOR` is calibrated, not guessed: `npm run eval` reports the weakest real match and the loudest off-topic score for this model (≈0.52 vs ≈0.49). Re-run the eval before touching the floor, the model, or the ranking weights, and add a case to `evals/cases.json` when you change retrieval behaviour.
- The `src/ai` modules use explicit `.js` import extensions so Node can run the same files the app imports (the eval and the tests do). Keep that.
- Indexing is incremental by content hash (`hashNote` includes the model id). `syncIndex` dedupes concurrent runs and returns the active promise; `rebuildIndex` clears first. Both are safe to call from components.
- Indexing starts when `Ask` or `Settings` mounts, not at app boot — the model download is tens of megabytes and shouldn't happen on a first visit to the library.
- The Ask page has two modes: `search` (plain keyword search) and `ai` (the pipeline above). The choice is remembered in `localStorage["recall.ask.mode"]`; it defaults to `ai` when a key exists, otherwise `search`. Normal search lives in `src/utils/searchNotes.js` (pure and unit-tested with `searchNotes.test.js`), never starts `syncIndex` or the embedding worker, and must stay that way — the sync effect is gated on `mode === "ai"`. Switching modes cancels any in-flight answer and clears the transient output.
- `src/demo/demoNotes.js` holds the six sample notes, mirrored from `evals/cases.json` (a test fails if they drift). Their ids are stable (`demo-*`) and `demoNotesMissing` makes loading idempotent. `?demo=1` seeds before the first render in `main.jsx` — never in an effect, and never when the library already has notes; the empty states in `Paste` and `Ask` dispatch the same `loadDemoNotes` action.
- In `saveNoteChunks`, delete the note's old chunks from the cursor's completion callback *before* putting new ones. Queueing puts alongside the cursor deletes erases them.
- Stay within the free query budget: one chunk per note in results, a relevance floor so unrelated questions return nothing, and `max_tokens: 1024`.
- `chat.js` streams SSE, retries rate limits/5xx/network twice with backoff, then tries the fallback model; it never restarts once text has been shown. Error codes are prefix-based (`MISSING_KEY:`, `AUTH:`, `RATE:`, `NETWORK:`, `PROVIDER:`) and `describeAiError` turns them into copy. Keep that contract when adding failure paths.
- Reasoning models (`gpt-oss-*`) get `reasoning_effort: "low"` so the answer isn't squeezed out by thinking tokens.

## Conventions

- UI copy is sentence case and action-matched: the button "Save note" produces "Note saved". Keep new strings consistent.
- The interface says **note**; the routes (`/pastes`), the storage key (`pastes`), the `pasteId` query param, and the slice/component names still say paste. That split is deliberate - don't rename the persistent identifiers without a migration.
- Empty and error states should offer a next action, not just a message.
- Icon-only buttons need both `aria-label` and `title`; search uses an sr-only label. Global `:focus-visible` styling is defined in `index.css`.

## Deploy

- The app ships to GitHub Pages at `/recall/`. `vite.config.js` uses that as the build base and `/` for the dev server; `BASE_PATH` overrides it for another host.
- The router's `basename` and shared note links both read `import.meta.env.BASE_URL`. Never hardcode a leading `/` for an in-app link or a share URL, or it breaks on Pages.
- `.github/workflows/pages.yml` builds, copies `index.html` to `404.html` (Pages has no SPA fallback, so deep links would 404 otherwise), and deploys. `vite preview` ignores the base and serves at the root; to test the real subpath, serve `dist` from a `<root>/recall/` folder.
