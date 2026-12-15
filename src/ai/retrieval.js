import { RELEVANCE_FLOOR } from "./config.js";

const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "but", "if", "then", "of", "to", "in", "on",
  "for", "with", "is", "are", "was", "were", "be", "been", "being", "it", "this",
  "that", "these", "those", "i", "you", "we", "they", "he", "she", "my", "your",
  "our", "their", "what", "when", "where", "which", "who", "whom", "whose", "how",
  "do", "does", "did", "about", "from", "as", "at", "by", "can", "could", "should",
  "would", "will", "just", "not", "no", "yes", "so", "than", "too", "very", "me",
  "mine", "us", "them", "any", "all", "some", "there", "here", "into", "over",
]);

export function tokenize(text) {
  const words = (text ?? "").toLowerCase().match(/[a-z0-9][a-z0-9'-]*/g) ?? [];
  return words.filter((word) => word.length > 2 && !STOP_WORDS.has(word));
}

/** Vectors are stored normalized, so the dot product is the cosine similarity. */
export function cosine(a, b) {
  if (!a || !b || a.length !== b.length) {
    return 0;
  }

  let dot = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
  }
  return dot;
}

/**
 * Ranks chunks with a hybrid score: semantic similarity plus a small lexical
 * boost so exact keywords win ties. Keeps the best chunk per note by default.
 */
export function rankChunks(
  query,
  queryVector,
  chunks,
  { limit = 5, minSemantic = RELEVANCE_FLOOR, minLexical = 0.5, perNote = 1 } = {},
) {
  const queryTokens = tokenize(query);
  const queryTokenSet = new Set(queryTokens);

  const scored = chunks.map((chunk) => {
    const semantic = cosine(queryVector, chunk.vector);
    const chunkTokens = new Set(tokenize(`${chunk.title} ${chunk.text}`));
    let hits = 0;
    for (const token of queryTokenSet) {
      if (chunkTokens.has(token)) {
        hits += 1;
      }
    }
    const lexical = queryTokens.length ? hits / queryTokens.length : 0;

    return { ...chunk, semantic, lexical, score: semantic + lexical * 0.12 };
  });

  scored.sort((left, right) => right.score - left.score);

  const picked = [];
  const seen = new Map();

  for (const chunk of scored) {
    if (chunk.semantic < minSemantic && chunk.lexical < minLexical) {
      continue;
    }

    const used = seen.get(chunk.noteId) ?? 0;
    if (used >= perNote) {
      continue;
    }
    seen.set(chunk.noteId, used + 1);
    picked.push(chunk);

    if (picked.length >= limit) {
      break;
    }
  }

  return picked;
}
