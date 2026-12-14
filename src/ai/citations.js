/**
 * Splits an answer into plain text and `[n]` citation tokens so the UI can turn
 * each one into a link to the note it refers to.
 */
export function splitCitations(text) {
  return (text ?? "")
    .split(/(\[\d+\])/g)
    .filter((part) => part !== "")
    .map((part) => {
      const match = /^\[(\d+)\]$/.exec(part);
      if (!match) {
        return { type: "text", text: part };
      }
      return { type: "citation", number: Number(match[1]), raw: part };
    });
}

/** A citation is only a link when a source with that number exists. */
export function sourceFor(citation, sources) {
  if (citation?.type !== "citation") {
    return null;
  }
  return sources?.[citation.number - 1] ?? null;
}
