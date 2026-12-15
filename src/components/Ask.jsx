import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { splitCitations, sourceFor } from "../ai/citations";
import { describeAiError, streamAnswer } from "../ai/chat";
import { EMBEDDING_QUERY_PREFIX } from "../ai/config";
import { embedText } from "../ai/embeddings";
import { syncIndex } from "../ai/indexer";
import { logAsk } from "../ai/log";
import { buildMessages } from "../ai/prompt";
import { rankChunks } from "../ai/retrieval";
import { getAllChunks } from "../ai/vectorStore";
import { DEMO_QUESTION } from "../demo/demoNotes";
import { useIndexStatus, useModelProgress } from "../hooks/useAiStatus";
import { loadDemoNotes } from "../redux/pasteSlice";

function AnswerWithCitations({ text, sources }) {
  return (
    <p className="mt-4 whitespace-pre-wrap break-words text-[15px] leading-7 text-ink">
      {splitCitations(text).map((part, index) => {
        const source = sourceFor(part, sources);

        if (!source) {
          return <span key={index}>{part.text ?? part.raw}</span>;
        }

        return (
          <Link
            key={index}
            to={`/pastes/${source.noteId}`}
            title={source.title}
            className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-surface-2 px-1 align-super text-[10px] font-semibold leading-none text-accent no-underline transition-colors hover:bg-accent hover:text-on-accent"
          >
            {part.number}
          </Link>
        );
      })}
    </p>
  );
}

function IndexProgress({ status, progress }) {
  if (status.state === "checking" || status.state === "indexing") {
    const percent = status.total
      ? Math.round((status.done / status.total) * 100)
      : null;

    return (
      <div className="mt-4" role="status" aria-live="polite">
        <p className="text-xs text-muted">
          {status.message || "Preparing your notes…"}
          {status.total ? ` ${status.done}/${status.total}` : ""}
        </p>
        {percent !== null && (
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
        )}
      </div>
    );
  }

  if (status.state === "error") {
    return (
      <p className="mt-4 text-xs text-danger" role="alert">
        Indexing failed: {status.error}
      </p>
    );
  }

  if (
    status.state !== "ready" &&
    progress?.status === "progress" &&
    typeof progress.progress === "number"
  ) {
    return (
      <p className="mt-4 text-xs text-muted" role="status" aria-live="polite">
        Downloading the embedding model… {Math.round(progress.progress)}%
      </p>
    );
  }

  return null;
}

function formatSeconds(ms) {
  return `${Math.max(0, Math.round(ms / 100) / 10)}s`;
}

const Ask = () => {
  const notes = useSelector((state) => state.paste.pastes);
  const { apiKey, baseUrl, model, fallbackModel } = useSelector(
    (state) => state.ai,
  );
  const dispatch = useDispatch();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState([]);
  const [phase, setPhase] = useState("idle");
  const [error, setError] = useState("");
  const [usage, setUsage] = useState(null);
  const abortRef = useRef(null);
  const indexStatus = useIndexStatus();
  const modelProgress = useModelProgress();
  const busy = phase === "retrieving" || phase === "streaming";

  useEffect(() => {
    if (!notes.length) {
      return;
    }
    syncIndex(notes).catch(() => {
      // The indexer publishes its own error state.
    });
  }, [notes]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function stop() {
    abortRef.current?.abort();
  }

  function loadDemo() {
    dispatch(loadDemoNotes());
    setQuestion(DEMO_QUESTION);
  }

  async function handleAsk(event) {
    event.preventDefault();
    const query = question.trim();

    if (!query || busy) {
      return;
    }

    if (!apiKey) {
      setError("MISSING_KEY:");
      setPhase("error");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase("retrieving");
    setError("");
    setAnswer("");
    setSources([]);
    setUsage(null);

    try {
      await syncIndex(notes);

      const queryVector = await embedText(
        `${EMBEDDING_QUERY_PREFIX}${query}`,
      );
      const chunks = await getAllChunks();
      const top = rankChunks(query, queryVector, chunks);

      if (!top.length) {
        setPhase("empty");
        return;
      }

      setSources(top);
      setPhase("streaming");

      const startedAt = performance.now();
      let full = "";
      let reportedUsage = null;
      let usedModel = model;

      for await (const delta of streamAnswer({
        apiKey,
        baseUrl,
        models: [model, fallbackModel],
        messages: buildMessages(query, top),
        signal: controller.signal,
        onUsage: (value) => {
          reportedUsage = value;
        },
        onModel: (value) => {
          usedModel = value;
        },
      })) {
        full += delta;
        setAnswer(full);
      }

      const entry = {
        question: query,
        model: usedModel,
        latencyMs: Math.round(performance.now() - startedAt),
        promptTokens: reportedUsage?.prompt_tokens ?? null,
        completionTokens: reportedUsage?.completion_tokens ?? null,
        sources: top.length,
      };

      logAsk(entry);
      setUsage(entry);
      setPhase("done");
    } catch (caught) {
      if (caught?.name === "AbortError") {
        setPhase("done");
        return;
      }

      setError(describeAiError(caught));
      setPhase("error");
    }
  }

  function handleKeyDown(event) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      handleAsk(event);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">
        Ask
      </p>
      <h1 className="mt-3 font-display text-5xl leading-none tracking-[-0.02em] sm:text-6xl">
        Ask your notes.
      </h1>
      <p className="mt-4 max-w-xl text-[15px] leading-7 text-muted">
        Retrieval runs in your browser, so nothing is searched on a server. Your
        API key is only used to write the answer from the notes it finds.
      </p>

      {!apiKey && (
        <div className="mt-6 rounded-lg border border-line bg-surface-2 p-4 text-sm leading-6">
          <p className="font-semibold text-ink">Add an API key first.</p>
          <p className="mt-1 text-muted">
            Keys stay in this browser and are sent only to the provider you set.
          </p>
          <Link to="/settings" className="btn btn-primary mt-3">
            Open settings
          </Link>
        </div>
      )}

      {notes.length === 0 ? (
        <div className="mt-10 border-t border-line pt-10">
          <p className="font-display text-4xl leading-tight">
            There is nothing to ask yet.
          </p>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Save a note with the detail you would want back later, then ask about
            it here. Or load six sample notes and ask about those.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link to="/" className="btn btn-primary">
              Write a note
            </Link>
            <button type="button" className="btn btn-secondary" onClick={loadDemo}>
              Load demo notes
            </button>
          </div>
        </div>
      ) : (
        <>
          <form onSubmit={handleAsk} onKeyDown={handleKeyDown} className="mt-8">
            <label htmlFor="ask-question" className="text-xs font-medium text-muted">
              Question
            </label>
            <textarea
              id="ask-question"
              rows={3}
              className="field mt-2 resize-y"
              placeholder="What did I decide about the deployment setup?"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              disabled={phase === "streaming"}
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted">
                Ctrl + Enter asks · {notes.length}{" "}
                {notes.length === 1 ? "note" : "notes"} available
              </p>
              <div className="flex items-center gap-2">
                {busy && (
                  <button type="button" className="btn btn-secondary" onClick={stop}>
                    Stop
                  </button>
                )}
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!question.trim() || busy}
                >
                  {busy ? "Thinking…" : "Ask"}
                </button>
              </div>
            </div>
          </form>

          <IndexProgress status={indexStatus} progress={modelProgress} />

          {phase === "empty" && (
            <div className="mt-8 rounded-xl border border-line bg-surface p-5">
              <p className="font-display text-2xl leading-snug">
                Nothing in your notes matches that yet.
              </p>
              <p className="mt-2 text-sm leading-6 text-muted">
                Try different words, or write a note that answers it.
              </p>
              <Link to="/" className="btn btn-secondary mt-4">
                Write a note
              </Link>
            </div>
          )}

          {phase === "error" && (
            <div
              role="alert"
              className="mt-6 rounded-lg border border-line bg-surface-2 p-4"
            >
              <p className="text-sm leading-6 text-danger">{error}</p>
              {!apiKey && (
                <Link to="/settings" className="btn btn-secondary mt-3">
                  Open settings
                </Link>
              )}
            </div>
          )}

          {(answer || phase === "streaming") && (
            <section
              aria-busy={phase === "streaming"}
              className="sheet mt-8 p-5 sm:p-6"
            >
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">
                Answer
              </p>
              {answer ? (
                <AnswerWithCitations text={answer} sources={sources} />
              ) : (
                <p className="mt-4 text-sm text-muted">Reading your notes…</p>
              )}
            </section>
          )}

          {sources.length > 0 && (
            <section className="mt-8 border-t border-line pt-6">
              <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-muted">
                Sources
              </h2>
              <ol className="mt-3 space-y-3">
                {sources.map((source, index) => (
                  <li
                    key={source.id}
                    className="rounded-lg border border-line bg-surface p-4"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <Link
                        to={`/pastes/${source.noteId}`}
                        className="font-display text-xl leading-snug transition-colors hover:text-accent"
                      >
                        <span className="mr-2 text-sm text-muted">{index + 1}.</span>
                        {source.title}
                      </Link>
                      <span className="shrink-0 text-[11px] text-muted">
                        {Math.round(source.semantic * 100)}% match
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-3 break-words text-sm leading-6 text-muted">
                      {source.text}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {usage && (
            <p className="mt-4 text-xs text-muted">
              {formatSeconds(usage.latencyMs)} ·{" "}
              {usage.promptTokens ?? "?"} tokens in ·{" "}
              {usage.completionTokens ?? "?"} out · {usage.model}
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default Ask;
