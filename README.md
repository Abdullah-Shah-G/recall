# Recall

[![CI](https://github.com/Abdullah-Shah-G/recall/actions/workflows/ci.yml/badge.svg)](https://github.com/Abdullah-Shah-G/recall/actions/workflows/ci.yml)

A quiet place to keep the snippets, links, and thoughts worth keeping — and to ask
for them back in plain language.

Recall searches your own notes, either as plain keyword search or as an AI answer
written from the notes it finds. In AI mode the retrieval runs in your browser,
the answer is written by the model you point it at, and every claim it makes is
linked back to the note it came from.

**[Try it live](https://abdullah-shah-g.github.io/recall/ask?demo=1)** — that link
loads six sample notes, so you can search them straight away or switch to AI mode
to ask a question. AI answers need your own key; normal search does not.

![Asking the demo notes "Which host serves the backend half of my app?": the answer streams in with a numbered citation, the matching note is listed with its match score, and the citation opens that note](docs/demo.gif)

*A real answer over the six sample notes: `openai/gpt-oss-120b`, 199 tokens in,
34 out, 0.5 s — the paraphrase still found "Deployment setup" at a 52% match.*

## What works today

- Write and edit a note with a title and body.
- Browse notes newest-first in a library, search titles and content.
- Copy, share (Web Share with a clipboard fallback), and delete.
- **Normal search or AI answers**: the Ask page switches between a plain keyword
  search (matching snippets, no API key, no model download) and AI mode, where a
  question gets a streamed answer with numbered citations that open the source
  note, plus a "why this note" list with match scores.
- Token, latency, and source counts for every answer, kept in a local log.
- Light and dark themes that follow your OS setting.
- Everything persists in the browser — no account, no server, no database.

## How an answer is made

The Ask page has two modes. **Normal search** stays on this device: it matches
words across note titles and text and returns snippets, with no API key and no
model download. **AI answer** runs the pipeline below and uses your key.

```text
note saved ─► chunked ─► embedded (bge-small-en-v1.5, web worker) ─► IndexedDB
                                                                       │
question ─► embedded ─────────────────────────────────────────────────┤
                                                                       ▼
                          hybrid rank (cosine similarity + keyword overlap)
                                                                       │
                             top notes + question ─► your model ─► streamed
                                                                    answer
                                                                       │
                                                     [1] links back to the note
```

- **Embeddings** use `Xenova/bge-small-en-v1.5` through transformers.js, quantised
  and run in a web worker so typing never stutters. The first visit to `/ask`
  downloads the model (~35 MB) once; the browser caches it after that.
- **The index** lives in IndexedDB (`recall-index`) and is kept in step with your
  notes by a content hash: edited notes are re-embedded, deleted ones are pruned,
  untouched ones cost nothing. The model id is part of that hash, so changing
  models rebuilds the index by itself.
- **Retrieval** blends semantic similarity with lexical overlap, keeps one chunk
  per note, and drops anything below a relevance floor — so an unrelated question
  gets "nothing in your notes matches that" instead of a confident guess. The
  floor is calibrated, not guessed: see [Evals](#evals).
- **Answers** come from any OpenAI-compatible endpoint, streamed over SSE. The
  key is yours, stored in `localStorage`, and sent only to the endpoint you set.
  A rate limit or outage is retried twice, then another model is tried; once text
  is on screen a failure is reported rather than restarted.

## Run it

```bash
npm install
npm run dev
```

Open the URL Vite prints, write a note or two, then search the library. For AI
answers, open **Settings** and paste a
[Groq API key](https://console.groq.com/keys). Groq's default here is
`openai/gpt-oss-120b`; any OpenAI-compatible base URL and model id works, so a
local server or another provider is fine too.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npm run lint` | ESLint (flat config) |
| `npm run test` | Unit tests (Vitest) |
| `npm run eval` | Retrieval eval against `evals/cases.json` |

## Sample notes

Nothing to ask yet? `/ask?demo=1` seeds six sample notes into an empty library
and leaves you on the ask page, and the Library's empty state has a **Load demo
notes** button that does the same in place. The notes are the ones `npm run eval`
runs against, so the first question you ask is one the eval has already checked.
Notes you already have are never touched, and loading the demo twice adds
nothing.

## Evals

`evals/cases.json` holds a small note collection, questions that a real person
would ask it, and questions that nothing in it answers. `npm run eval` runs the
same chunking, embeddings and ranking the app uses, and fails when the right note
does not come back first or when an off-topic question is answered anyway.

```text
17/17 passed · recall@3 1.00 · MRR 1.00
```

That is how the embedding model got picked. On the same cases,
`all-MiniLM-L6-v2` could not retrieve a paraphrased question at all ("which host
serves the backend half of my app?") and answered "what will the weather be in
Osaka?" from the Lisbon note. `bge-small-en-v1.5` ranks every answerable question
first and keeps its off-topic scores below the floor. `multilingual-e5-small` was
also measured and rejected: it scored everything between 0.72 and 0.90, so there
was no way to tell a match from a non-match.

The floor in `src/ai/config.js` is where that shows up: weakest real match ≈ 0.52,
loudest off-topic ≈ 0.49. Re-run the eval before moving it.

## Project structure

```text
src/
  App.jsx                routes
  ai/
    config.js            model ids, storage keys, settings read/write
    chunk.js             sentence-aware chunking with overlap
    embedder.worker.js   transformers.js pipeline, runs off the main thread
    embeddings.js        worker client: download progress, batched embed
    indexer.js           incremental sync + full rebuild, index status
    vectorStore.js       IndexedDB chunks/notes stores
    retrieval.js         hybrid ranking, one chunk per note, relevance floor
    citations.js         splits "[1]" markers out of an answer
    prompt.js            the system prompt + numbered sources
    chat.js              SSE streaming client, retries, fallback, error copy
    log.js               local log of ask latency and tokens
  components/
    Layout.jsx           nav, main column, footer
    NavBar.jsx           wordmark + navigation
    Home.jsx             note editor (create + edit)
    Paste.jsx            library list, search, actions
    ViewPaste.jsx        single note view
    Ask.jsx              normal / AI modes, streamed answer, citations, sources
    Settings.jsx         API key, local index controls, recent asks
  redux/                 pasteSlice (notes) + aiSlice (settings)
  demo/demoNotes.js      six sample notes for the demo, stable ids
  hooks/useAiStatus.js   index status + model download progress
  index.css              design tokens and component classes
  utils/
    searchNotes.js       plain keyword search with ranked snippets
    formatDate.js
evals/
  cases.json             notes, answerable questions, off-topic questions
  run.js                 retrieval eval, no API key needed
```

## Deploy

`npm run build` writes a static `dist/` — any host works. This repo deploys
itself to GitHub Pages (`.github/workflows/pages.yml`) on every push to `main`:

- `vite.config.js` builds with base `/recall/`, because a project site is served
  from a subpath; the dev server stays at the root. Set `BASE_PATH` to build for
  a host that serves from the root.
- The router takes its `basename` from `import.meta.env.BASE_URL`, and shared
  note links include the same prefix, so `/recall/pastes/<id>` works.
- GitHub Pages has no SPA fallback, so the workflow copies `index.html` to
  `404.html`; a deep link boots the app even though Pages reports a 404 status.

## Roadmap

- [x] Notes library: create, edit, search, copy, share, delete
- [x] Rename from Paste Notes to Recall
- [x] Ask-your-notes: local embeddings, streamed answers, citations
- [x] Normal keyword search mode alongside AI answers
- [x] Token / latency / source logging
- [x] Retry with backoff and fallback to a second model
- [x] Retrieval eval with answerable and off-topic cases
- [x] Unit tests for chunking, ranking, streaming, indexing, citations
- [x] CI on GitHub Actions: lint, tests, eval, build
- [x] Public demo with seeded notes, deployed to GitHub Pages

## Data and privacy

- Notes are stored in `localStorage` under the `pastes` key. The key keeps its
  original name on purpose, so notes saved before the rename still load.
- Normal search never leaves the device. In AI mode, the embedding model and
  the vector index stay in your browser; nothing is sent anywhere to retrieve.
- When you ask a question in AI mode, the text of the few notes used as sources
  goes to the provider you configured, along with the question. That is the only
  network call the app makes besides downloading the model.
- The API key sits in `localStorage` in plain text, like any browser-stored
  secret: fine for your own machine, not something to share. Clearing site data
  removes the key, the notes, and the index.
