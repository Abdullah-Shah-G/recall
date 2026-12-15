import { useState } from "react";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { removeFromPastes, loadDemoNotes } from "../redux/pasteSlice";
import { formatDate } from "../utils/formatDate";

function previewOf(content) {
  return (content ?? "").replace(/\s+/g, " ").trim();
}

const Paste = () => {
  const pastes = useSelector((state) => state.paste.pastes);
  const dispatch = useDispatch();
  const [searchTerm, setSearchTerm] = useState("");
  const query = searchTerm.trim().toLowerCase();

  const filteredData = pastes
    .filter((paste) => {
      if (!query) {
        return true;
      }

      return (
        (paste.title ?? "").toLowerCase().includes(query) ||
        (paste.content ?? "").toLowerCase().includes(query)
      );
    })
    .slice()
    .reverse();

  async function handleCopy(paste) {
    try {
      await navigator.clipboard.writeText(paste.content ?? "");
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Couldn't copy this note");
    }
  }

  async function handleShare(paste) {
    // BASE_URL is "/recall/" on GitHub Pages, so shared links keep the prefix.
    const url = `${window.location.origin}${import.meta.env.BASE_URL}pastes/${paste._id}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: paste.title || "Recall",
          text: (paste.content ?? "").slice(0, 140),
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
    } catch (error) {
      if (error?.name !== "AbortError") {
        toast.error("Couldn't share this note");
      }
    }
  }

  function handleDelete(paste) {
    const label = paste.title ? `“${paste.title}”` : "this note";

    if (window.confirm(`Delete ${label}? This can't be undone.`)) {
      dispatch(removeFromPastes(paste._id));
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-5xl leading-none tracking-[-0.02em] sm:text-6xl">
            Library
          </h1>
          <p className="mt-3 text-sm text-muted">
            {pastes.length === 0
              ? "No notes yet."
              : `${pastes.length} ${pastes.length === 1 ? "note" : "notes"} saved, newest first.`}
          </p>
        </div>
        <Link to="/" className="btn btn-primary self-start sm:self-auto">
          New note
        </Link>
      </div>

      {pastes.length > 0 && (
        <div className="mt-8 w-full max-w-md">
          <div className="relative">
            <label htmlFor="paste-search" className="sr-only">
              Search notes
            </label>
            <input
              id="paste-search"
              type="search"
              className="field"
              placeholder="Search notes"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>
        </div>
      )}

      {filteredData.length > 0 ? (
        <div className="mt-10 border-t border-line">
          {filteredData.map((paste) => (
            <article
              key={paste._id}
              className="group grid gap-3 border-b border-line py-6 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] sm:items-start sm:gap-6"
            >
              <time
                dateTime={paste.createdAt}
                className="text-xs text-muted sm:pt-1.5"
              >
                {formatDate(paste.createdAt)}
              </time>

              <div className="min-w-0">
                <h2 className="font-display text-2xl leading-snug">
                  <Link
                    to={`/pastes/${paste._id}`}
                    className="transition-colors hover:text-accent"
                  >
                    {paste.title || "Untitled note"}
                  </Link>
                </h2>
                <p className="mt-1.5 line-clamp-2 break-words text-sm leading-6 text-muted">
                  {previewOf(paste.content) || "No content."}
                </p>
              </div>

              <div className="flex items-center gap-1 sm:opacity-70 sm:transition-opacity sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                <Link to={`/?pasteId=${paste._id}`} className="btn btn-quiet">
                  Edit
                </Link>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => handleCopy(paste)}
                >
                  Copy
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => handleShare(paste)}
                >
                  Share
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => handleDelete(paste)}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : pastes.length === 0 ? (
        <div className="mt-10 border-t border-line pt-12">
          <p className="font-display text-4xl leading-tight">Start with one line.</p>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Save a snippet, a link, or a thought and it will show up here. Or load
            six sample notes and ask questions about those.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link to="/" className="btn btn-primary">
              Write your first note
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => dispatch(loadDemoNotes())}
            >
              Load demo notes
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-10 border-t border-line pt-12">
          <p className="font-display text-4xl leading-tight">No matches.</p>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Nothing matches “{searchTerm.trim()}”. Try a different word.
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-6"
            onClick={() => setSearchTerm("")}
          >
            Clear search
          </button>
        </div>
      )}
    </div>
  );
};

export default Paste;
