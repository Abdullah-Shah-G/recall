import toast from "react-hot-toast";
import { useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import { formatDate } from "../utils/formatDate";
import { ArrowLeftIcon, CopyIcon, PencilIcon } from "./icons";

const ViewPaste = () => {
  const { id } = useParams();
  const paste = useSelector((state) =>
    state.paste.pastes.find((item) => item._id === id),
  );

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(paste.content ?? "");
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Couldn't copy this paste");
    }
  }

  if (!paste) {
    return (
      <div className="mx-auto max-w-xl">
        <p className="font-display text-5xl leading-none">
          This paste isn't here.
        </p>
        <p className="mt-4 text-sm leading-6 text-muted">
          It may have been deleted, or the link might be wrong.
        </p>
        <Link to="/pastes" className="btn btn-secondary mt-7">
          <ArrowLeftIcon />
          Back to the library
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[68ch]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/pastes"
          className="inline-flex items-center gap-2 text-sm font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeftIcon />
          All pastes
        </Link>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-secondary" onClick={handleCopy}>
            <CopyIcon />
            Copy
          </button>
          <Link to={`/?pasteId=${paste._id}`} className="btn btn-secondary">
            <PencilIcon />
            Edit
          </Link>
        </div>
      </div>

      <article className="mt-10">
        <time
          dateTime={paste.createdAt}
          className="text-xs font-medium text-muted"
        >
          {formatDate(paste.createdAt)}
        </time>
        <h1 className="mt-3 font-display text-4xl leading-[1.05] tracking-[-0.01em] sm:text-6xl">
          {paste.title || "Untitled paste"}
        </h1>
        <div className="mt-8 border-t border-line pt-8">
          <p className="whitespace-pre-wrap break-words text-[15px] leading-7 text-ink">
            {paste.content || "This paste is empty."}
          </p>
        </div>
      </article>
    </div>
  );
};

export default ViewPaste;
