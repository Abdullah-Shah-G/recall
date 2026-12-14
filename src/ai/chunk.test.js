import { describe, expect, it } from "vitest";
import { chunkText } from "./chunk.js";

describe("chunkText", () => {
  it("returns nothing for empty or whitespace-only notes", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("   \n\n  ")).toEqual([]);
    expect(chunkText(undefined)).toEqual([]);
  });

  it("keeps a short note as one chunk, trimmed", () => {
    expect(chunkText("  a short note  ")).toEqual(["a short note"]);
  });

  it("keeps a note exactly at the limit as one chunk", () => {
    const text = "a".repeat(700);
    expect(chunkText(text)).toHaveLength(1);
  });

  it("splits a long note into several non-empty chunks", () => {
    const text = Array.from(
      { length: 60 },
      (_, index) => `Sentence ${index} talks about deployment and testing.`,
    ).join(" ");

    const chunks = chunkText(text);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.trim().length > 0)).toBe(true);
    expect(chunks.every((chunk) => chunk.length <= 700 + 4)).toBe(true);
  });

  it("carries context across a chunk boundary", () => {
    const text = Array.from(
      { length: 40 },
      (_, index) => `Point ${index} is about the release checklist.`,
    ).join(" ");

    const chunks = chunkText(text);

    // The tail of one chunk reappears at the head of the next.
    const tail = chunks[0].slice(-40).trim();
    const word = tail.split(" ").pop();
    expect(chunks[1].includes(word)).toBe(true);
  });

  it("hard-splits text with no sentence punctuation", () => {
    const text = `${"word ".repeat(400)}end`;
    const chunks = chunkText(text);

    // A chunk is at most one piece plus the overlap carried from the previous
    // one, so the ceiling is maxChars + overlapChars, not maxChars.
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 700 + 140)).toBe(true);
  });

  it("normalises Windows line endings", () => {
    expect(chunkText("line one\r\nline two")).toEqual(["line one\nline two"]);
  });
});
