# Recall

A quiet place to keep the snippets, links, and thoughts worth keeping — and to ask
for them back in plain language.

Recall answers questions from your own notes. The retrieval runs in your browser,
the answer is written by the model you point it at, and every claim it makes is
linked back to the note it came from.

## What works today

- Write and edit a note with a title and body.
- Browse notes newest-first in a library, search titles and content.
- Copy, share (Web Share with a clipboard fallback), and delete.
- **Ask your notes**: a question gets a streamed answer with numbered citations
  that open the source note, plus a "why this note" list with match scores.
- Token, latency, and source counts for every answer, kept in a local log.
- Light and dark themes that follow your OS setting.
- Everything persists in the browser — no account, no server, no database.

## How an answer is made

```text
note saved ─► chunked ─► embedded (all-MiniLM-L6-v2, web worker) ─► IndexedDB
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

- **Embeddings** use `Xenova/all-MiniLM-L6-v2` through transformers.js, quantised
  and run in a web worker so typing never stutters. The first visit to `/ask`
  downloads the model (~23 MB) once; the browser caches it after that.
- **The index** lives in IndexedDB (`recall-index`) and is kept in step with your
  notes by a content hash: edited notes are re-embedded, deleted ones are pruned,
  untouched ones cost nothing.
- **Retrieval** blends semantic similarity with lexical overlap, keeps one chunk
  per note, and drops anything below a relevance floor — so an unrelated question
  gets "nothing in your notes matches that" instead of a confident guess.
- **Answers** come from any OpenAI-compatible endpoint, streamed over SSE. The
  key is yours, stored in `localStorage`, and sent only to the endpoint you set.

## Run it

```bash
npm install
npm run dev
```

Open the URL Vite prints, write a note or two, then open **Settings** and paste a
[Groq API key](https://console.groq.com/keys). Groq's default here is
`openai/gpt-oss-120b`; any OpenAI-compatible base URL and model id works, so a
local server or another provider is fine too.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npm run lint` | ESLint (flat config) |

There is no test script yet — see the roadmap.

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
    retrieval.js         hybrid ranking, one chunk per note
    prompt.js            the system prompt + numbered sources
    chat.js              SSE streaming client, error codes and copy
    log.js               local log of ask latency and tokens
  components/
    Layout.jsx           nav, main column, footer
    NavBar.jsx           wordmark + navigation
    Home.jsx             note editor (create + edit)
    Paste.jsx            library list, search, actions
    ViewPaste.jsx        single note view
    Ask.jsx              question, streamed answer, citations, sources
    Settings.jsx         API key, local index controls, recent asks
  redux/                 pasteSlice (notes) + aiSlice (settings)
  hooks/useAiStatus.js   index status + model download progress
  index.css              design tokens and component classes
  utils/formatDate.js
```

## Roadmap

- [x] Notes library: create, edit, search, copy, share, delete
- [x] Rename from Paste Notes to Recall
- [x] Ask-your-notes: local embeddings, streamed answers, citations
- [x] Token / latency / source logging
- [ ] Model fallback and retry with backoff
- [ ] Eval harness with recorded fixtures
- [ ] Tests for retrieval and citation parsing
- [ ] CI: lint, build, eval replay
- [ ] Public demo with seeded notes

## Data and privacy

- Notes are stored in `localStorage` under the `pastes` key. The key keeps its
  original name on purpose, so notes saved before the rename still load.
- The embedding model and the vector index stay in your browser. Nothing is sent
  anywhere to search.
- When you ask a question, the text of the few notes used as sources goes to the
  provider you configured, along with the question. That is the only network call
  the app makes besides downloading the model.
- The API key sits in `localStorage` in plain text, like any browser-stored
  secret: fine for your own machine, not something to share. Clearing site data
  removes the key, the notes, and the index.
