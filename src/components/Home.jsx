import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { addToPastes, updateToPastes } from "../redux/pasteSlice";
import { PencilIcon, PlusIcon } from "./icons";

const Editor = ({ paste, requestedPasteId, onDone }) => {
  const dispatch = useDispatch();
  const [title, setTitle] = useState(paste?.title ?? "");
  const [value, setValue] = useState(paste?.content ?? "");
  const isEditing = Boolean(paste);
  const canSave = title.trim().length > 0 || value.trim().length > 0;
  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;

  function savePaste(event) {
    event.preventDefault();

    if (!canSave) {
      return;
    }

    const nextPaste = {
      _id: paste?._id ?? Date.now().toString(36),
      title: title.trim() || "Untitled paste",
      content: value,
      createdAt: paste?.createdAt ?? new Date().toISOString(),
    };

    if (paste) {
      dispatch(updateToPastes(nextPaste));
    } else {
      dispatch(addToPastes(nextPaste));
    }

    setTitle("");
    setValue("");
    onDone();
  }

  function handleKeyDown(event) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      savePaste(event);
    }
  }

  return (
    <section className="sheet p-5 sm:p-8">
      <form onSubmit={savePaste} onKeyDown={handleKeyDown}>
        {requestedPasteId && !paste && (
          <p className="mb-5 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-muted">
            That paste no longer exists. Saving will create a new one.
          </p>
        )}

        <label htmlFor="paste-title" className="text-xs font-medium text-muted">
          Title
        </label>
        <input
          id="paste-title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Untitled paste"
          autoComplete="off"
          className="mt-1 w-full border-b border-line bg-transparent pb-3 font-display text-3xl leading-tight text-ink transition-colors placeholder:text-muted/50 focus:border-accent sm:text-[38px]"
        />

        <div className="mt-7 flex items-baseline justify-between gap-4">
          <label htmlFor="paste-content" className="text-xs font-medium text-muted">
            Content
          </label>
          <span className="text-[11px] text-muted">
            {wordCount} {wordCount === 1 ? "word" : "words"} · {value.length} characters
          </span>
        </div>
        <textarea
          id="paste-content"
          rows={9}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Paste a snippet, a link, or a thought…"
          className="mt-2 min-h-64 w-full resize-y border-0 bg-transparent p-0 text-[15px] leading-7 text-ink placeholder:text-muted/60"
        />

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
          <p className="text-xs text-muted">Ctrl/⌘ + Enter saves.</p>
          <div className="flex items-center gap-2">
            {isEditing && (
              <button type="button" className="btn btn-quiet" onClick={onDone}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={!canSave}>
              {isEditing ? <PencilIcon /> : <PlusIcon />}
              {isEditing ? "Update paste" : "Save paste"}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
};

const Home = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const pasteId = searchParams.get("pasteId");
  const allPastes = useSelector((state) => state.paste.pastes);
  const editingPaste = pasteId
    ? allPastes.find((paste) => paste._id === pasteId)
    : undefined;

  function finishEditing() {
    setSearchParams({});
  }

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-14">
      <section className="lg:sticky lg:top-28">
        <h1 className="font-display text-[40px] leading-[0.98] tracking-[-0.02em] sm:text-5xl lg:text-6xl">
          {editingPaste
            ? "Edit it until it's right."
            : "Keep what you'd otherwise lose."}
        </h1>
        <p className="mt-5 max-w-sm text-[15px] leading-7 text-muted">
          {editingPaste
            ? "Change the title or the words, then save. The date it was first written stays with it."
            : "Snippets, half-finished thoughts, links you'll want later. Write it down and it stays in this browser."}
        </p>

        <div className="mt-8 border-t border-line pt-5">
          <p className="text-sm text-muted">
            <span className="font-semibold text-ink">{allPastes.length}</span>{" "}
            {allPastes.length === 1 ? "paste" : "pastes"} in your library
          </p>
          <Link
            to="/pastes"
            className="mt-2 inline-flex text-sm font-semibold text-accent transition-colors hover:text-accent-strong"
          >
            Open the library
          </Link>
        </div>
      </section>

      <div className="sheet-stack">
        <Editor
          key={editingPaste?._id ?? "new"}
          paste={editingPaste}
          requestedPasteId={pasteId}
          onDone={finishEditing}
        />
      </div>
    </div>
  );
};

export default Home;
