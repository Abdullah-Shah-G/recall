import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { clearAskLog, readAskLog } from "../ai/log";
import { rebuildIndex, syncIndex } from "../ai/indexer";
import { countChunks } from "../ai/vectorStore";
import { useIndexStatus } from "../hooks/useAiStatus";
import { clearAiKey, updateAiSettings } from "../redux/aiSlice";

const STATUS_LABEL = {
  idle: "Not indexed yet",
  checking: "Checking the index…",
  indexing: "Indexing…",
  ready: "Up to date",
  error: "Indexing failed",
};

function formatWhen(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const Settings = () => {
  const dispatch = useDispatch();
  const settings = useSelector((state) => state.ai);
  const notes = useSelector((state) => state.paste.pastes);
  const [form, setForm] = useState(() => ({ ...settings }));
  const [revealKey, setRevealKey] = useState(false);
  const [chunks, setChunks] = useState(null);
  const [log, setLog] = useState(() => readAskLog());
  const indexStatus = useIndexStatus();

  useEffect(() => {
    if (!notes.length) {
      return;
    }
    syncIndex(notes).catch(() => {
      // The indexer publishes its own error state.
    });
  }, [notes]);

  useEffect(() => {
    let active = true;
    countChunks()
      .then((count) => {
        if (active) {
          setChunks(count);
        }
      })
      .catch(() => {
        if (active) {
          setChunks(null);
        }
      });
    return () => {
      active = false;
    };
  }, [indexStatus.state, indexStatus.done]);

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  function handleSave(event) {
    event.preventDefault();
    dispatch(updateAiSettings(form));
  }

  function handleClearKey() {
    dispatch(clearAiKey());
    setForm((current) => ({ ...current, apiKey: "" }));
  }

  async function handleRebuild() {
    const confirmed = window.confirm(
      "Rebuild the whole index? Your notes are not touched — only their local embeddings are replaced.",
    );
    if (!confirmed) {
      return;
    }

    try {
      await rebuildIndex(notes);
    } catch {
      // The indexer reports the failure through its status.
    }
  }

  function handleClearLog() {
    clearAskLog();
    setLog([]);
  }

  const busy = indexStatus.state === "checking" || indexStatus.state === "indexing";

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">
        Settings
      </p>
      <h1 className="mt-3 font-display text-5xl leading-none tracking-[-0.02em] sm:text-6xl">
        Bring your own key.
      </h1>
      <p className="mt-4 max-w-xl text-[15px] leading-7 text-muted">
        Recall has no backend. Answers come from an OpenAI-compatible API you
        choose, using a key that stays in this browser.
      </p>

      <form onSubmit={handleSave} className="sheet mt-8 space-y-6 p-5 sm:p-6">
        <div>
          <label htmlFor="ai-key" className="text-xs font-medium text-muted">
            API key
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="ai-key"
              type={revealKey ? "text" : "password"}
              className="field"
              placeholder="gsk_…"
              autoComplete="off"
              spellCheck={false}
              value={form.apiKey}
              onChange={update("apiKey")}
            />
            <button
              type="button"
              className="btn btn-secondary shrink-0"
              onClick={() => setRevealKey((value) => !value)}
            >
              {revealKey ? "Hide" : "Show"}
            </button>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted">
            Get a key at{" "}
            <a
              href="https://console.groq.com/keys"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-accent hover:text-accent-strong"
            >
              console.groq.com/keys
            </a>
            . It is stored in this browser and sent only to the endpoint below.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ai-base-url" className="text-xs font-medium text-muted">
              Base URL
            </label>
            <input
              id="ai-base-url"
              type="url"
              className="field mt-2"
              spellCheck={false}
              value={form.baseUrl}
              onChange={update("baseUrl")}
            />
          </div>
          <div>
            <label htmlFor="ai-model" className="text-xs font-medium text-muted">
              Model
            </label>
            <input
              id="ai-model"
              type="text"
              className="field mt-2"
              spellCheck={false}
              value={form.model}
              onChange={update("model")}
            />
            <p className="mt-2 text-xs leading-5 text-muted">
              Any OpenAI-compatible model id. On Groq, gpt-oss-120b is the
              default; gpt-oss-20b is faster.
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="ai-fallback-model"
            className="text-xs font-medium text-muted"
          >
            Fallback model
          </label>
          <input
            id="ai-fallback-model"
            type="text"
            className="field mt-2"
            spellCheck={false}
            placeholder="Optional — tried when the model above is unavailable"
            value={form.fallbackModel}
            onChange={update("fallbackModel")}
          />
          <p className="mt-2 text-xs leading-5 text-muted">
            Used only when the first model is rate limited, unknown, or down. A
            rate-limited request is retried twice before switching.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
          <button type="submit" className="btn btn-primary">
            Save settings
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClearKey}
            disabled={!settings.apiKey}
          >
            Remove key
          </button>
          <span className="ml-auto text-xs text-muted">
            {settings.apiKey ? "A key is saved in this browser." : "No key saved."}
          </span>
        </div>
      </form>

      <section className="mt-10 border-t border-line pt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl leading-none">Local index</h2>
            <p className="mt-2 text-sm text-muted">
              {STATUS_LABEL[indexStatus.state] ?? indexStatus.state} ·{" "}
              {chunks === null ? "—" : chunks} chunks from {notes.length}{" "}
              {notes.length === 1 ? "note" : "notes"}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleRebuild}
            disabled={!notes.length || busy}
          >
            Rebuild index
          </button>
        </div>
        {indexStatus.state === "error" && (
          <p className="mt-3 text-xs text-danger" role="alert">
            {indexStatus.error}
          </p>
        )}
        <p className="mt-3 text-xs leading-5 text-muted">
          Notes are chunked and embedded in a web worker with bge-small-en-v1.5,
          then stored in IndexedDB. The first run downloads the model once.
        </p>
      </section>

      <section className="mt-10 border-t border-line pt-6">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-3xl leading-none">Recent asks</h2>
          {log.length > 0 && (
            <button type="button" className="btn btn-quiet" onClick={handleClearLog}>
              Clear history
            </button>
          )}
        </div>

        {log.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Nothing yet. <Link to="/ask" className="font-medium text-accent hover:text-accent-strong">Ask a question</Link> and its tokens and latency will show here.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {log.map((entry) => (
              <li key={`${entry.at}-${entry.question}`} className="py-3">
                <p className="truncate text-sm text-ink">{entry.question}</p>
                <p className="mt-1 text-[11px] text-muted">
                  {formatWhen(entry.at)} · {Math.round(entry.latencyMs / 100) / 10}s ·{" "}
                  {entry.promptTokens ?? "?"} in / {entry.completionTokens ?? "?"} out ·{" "}
                  {entry.sources} {entry.sources === 1 ? "source" : "sources"} ·{" "}
                  {entry.model}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default Settings;
