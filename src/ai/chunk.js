const DEFAULT_MAX_CHARS = 700;
const DEFAULT_OVERLAP_CHARS = 140;

function overlapTail(text, size) {
  if (text.length <= size) {
    return text;
  }

  const tail = text.slice(-size);
  const firstSpace = tail.indexOf(" ");
  return firstSpace >= 0 ? tail.slice(firstSpace + 1) : tail;
}

function hardSplit(text, maxChars) {
  const words = text.split(/\s+/).filter(Boolean);
  const parts = [];
  let current = "";

  for (const word of words) {
    if (current && current.length + 1 + word.length > maxChars) {
      parts.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }

  if (current) {
    parts.push(current);
  }

  return parts;
}

/**
 * Splits a note body into overlapping, roughly sentence-sized chunks.
 * Small notes stay as a single chunk.
 */
export function chunkText(
  raw,
  { maxChars = DEFAULT_MAX_CHARS, overlapChars = DEFAULT_OVERLAP_CHARS } = {},
) {
  const text = (raw ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) {
    return [];
  }

  if (text.length <= maxChars) {
    return [text];
  }

  const sentences = text.match(/[^.!?\n]+[.!?]*\s*/g) ?? [text];
  const pieces = sentences.flatMap((sentence) =>
    sentence.length > maxChars ? hardSplit(sentence, maxChars) : [sentence],
  );

  const chunks = [];
  let current = "";

  for (const piece of pieces) {
    if (current && current.length + piece.length > maxChars) {
      chunks.push(current.trim());
      current = overlapTail(current, overlapChars) + piece;
    } else {
      current += piece;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks.filter(Boolean);
}
