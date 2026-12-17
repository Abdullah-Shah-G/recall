const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "but", "if", "then", "of", "to", "in", "on",
  "for", "with", "is", "are", "was", "were", "be", "been", "being", "it", "this",
  "that", "these", "those", "i", "you", "we", "they", "he", "she", "my", "your",
  "our", "their", "what", "when", "where", "which", "who", "whom", "whose", "how",
  "do", "does", "did", "about", "from", "as", "at", "by", "can", "could", "should",
  "would", "will", "just", "not", "no", "yes", "so", "than", "too", "very", "me",
  "mine", "us", "them", "any", "all", "some", "there", "here", "into", "over",
]);

const SNIPPET_LENGTH = 160;
const SNIPPET_LEAD = 48;
const SNIPPET_TRAIL = 96;

function queryTerms(query) {
  const words = query.toLowerCase().match(/[a-z0-9][a-z0-9'-]*/g) ?? [];
  const meaningful = words.filter(
    (word) => word.length > 2 && !STOP_WORDS.has(word),
  );
  return meaningful.length ? meaningful : words;
}

function buildSnippet(content, query, matchedTerms) {
  const text = (content ?? "").replace(/\s+/g, " ").trim();
  if (!text) {
    return "";
  }

  const lower = text.toLowerCase();
  let first = -1;
  let firstLength = 0;

  for (const needle of new Set([query, ...matchedTerms])) {
    if (!needle) {
      continue;
    }
    const at = lower.indexOf(needle);
    if (at >= 0 && (first === -1 || at < first)) {
      first = at;
      firstLength = needle.length;
    }
  }

  if (first === -1) {
    return text.length > SNIPPET_LENGTH
      ? `${text.slice(0, SNIPPET_LENGTH - 1).trimEnd()}…`
      : text;
  }

  const start = Math.max(0, first - SNIPPET_LEAD);
  const end = Math.min(
    text.length,
    Math.max(first + firstLength + SNIPPET_TRAIL, start + SNIPPET_LENGTH),
  );
  const before = start > 0 ? "…" : "";
  const after = end < text.length ? "…" : "";

  return `${before}${text.slice(start, end).trim()}${after}`;
}

/**
 * Plain keyword search over note titles and content. No model, no embeddings.
 * Natural-language queries ignore common stop words, and results rank title
 * matches and exact phrases above body-only matches, then newest first.
 */
export function searchNotes(notes, query, { limit = 20 } = {}) {
  const normalized = (query ?? "").trim().toLowerCase();
  if (!normalized || !Array.isArray(notes)) {
    return [];
  }

  const terms = queryTerms(normalized);
  const results = [];

  for (const note of notes) {
    const title = note?.title ?? "";
    const content = note?.content ?? "";
    const titleLower = title.toLowerCase();
    const contentLower = content.toLowerCase();
    const titleExact = titleLower.includes(normalized);
    const contentExact = contentLower.includes(normalized);
    const matchedTerms = [];
    let titleHits = 0;
    let contentHits = 0;

    for (const term of terms) {
      const inTitle = titleLower.includes(term);
      const inContent = contentLower.includes(term);

      if (inTitle) {
        titleHits += 1;
      }
      if (inContent) {
        contentHits += 1;
      }
      if (inTitle || inContent) {
        matchedTerms.push(term);
      }
    }

    if (!matchedTerms.length && !titleExact && !contentExact) {
      continue;
    }

    const everyTermMatched = matchedTerms.length === terms.length;
    const contentWordCount =
      contentLower.match(/[a-z0-9][a-z0-9'-]*/g)?.length ?? 0;
    const focus =
      contentHits && contentWordCount
        ? (contentHits / contentWordCount) * 10
        : 0;
    const score =
      (titleExact ? 12 : 0) +
      (contentExact ? 6 : 0) +
      titleHits * 4 +
      contentHits +
      focus +
      (everyTermMatched ? 3 : 0);

    results.push({
      noteId: note._id,
      title: title.trim() || "Untitled note",
      createdAt: note.createdAt,
      snippet: buildSnippet(content, normalized, matchedTerms),
      score,
    });
  }

  results.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    return String(right.createdAt ?? "").localeCompare(
      String(left.createdAt ?? ""),
    );
  });

  return results.slice(0, limit);
}
