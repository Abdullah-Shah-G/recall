import { describe, expect, it } from "vitest";
import { RELEVANCE_FLOOR } from "./config.js";
import { cosine, rankChunks, tokenize } from "./retrieval";

const vec = (...values) => Float32Array.from(values);

function chunk(id, noteId, title, text, vector) {
  return { id, noteId, title, text, vector };
}

describe("tokenize", () => {
  it("drops stop words, tiny words and punctuation noise", () => {
    expect(tokenize("What is the deployment, really?")).toEqual([
      "deployment",
      "really",
    ]);
  });

  it("keeps hyphenated and numeric words", () => {
    expect(tokenize("Use the 2-factor flow")).toEqual(["use", "2-factor", "flow"]);
  });

  it("handles empty input", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize(undefined)).toEqual([]);
  });
});

describe("cosine", () => {
  it("is 1 for identical normalised vectors", () => {
    expect(cosine(vec(1, 0, 0), vec(1, 0, 0))).toBeCloseTo(1);
  });

  it("is 0 for orthogonal vectors", () => {
    expect(cosine(vec(1, 0, 0), vec(0, 1, 0))).toBeCloseTo(0);
  });

  it("is 0 when lengths differ or a vector is missing", () => {
    expect(cosine(vec(1, 0), vec(1, 0, 0))).toBe(0);
    expect(cosine(null, vec(1))).toBe(0);
  });
});

describe("rankChunks", () => {
  const query = vec(1, 0, 0);

  it("puts the most similar chunk first", () => {
    const ranked = rankChunks("deployment", query, [
      chunk("b", "n2", "Cooking", "sourdough starter", vec(0, 1, 0)),
      chunk("a", "n1", "Deploy", "deployment steps", vec(1, 0, 0)),
    ]);

    expect(ranked.map((row) => row.id)).toEqual(["a"]);
  });

  it("drops chunks below both floors", () => {
    const ranked = rankChunks(
      "deployment",
      query,
      [chunk("x", "n1", "Cooking", "sourdough starter", vec(0, 1, 0))],
      { minSemantic: 0.22, minLexical: 0.5 },
    );

    expect(ranked).toEqual([]);
  });

  it("uses the calibrated relevance floor by default", () => {
    const barelyBelow = vec(RELEVANCE_FLOOR - 0.01, 1, 0);
    const barelyAbove = vec(RELEVANCE_FLOOR + 0.01, 0, 1);

    expect(
      rankChunks("unmatched words", query, [
        chunk("below", "n1", "Note", "text", barelyBelow),
        chunk("above", "n2", "Note", "text", barelyAbove),
      ]).map((row) => row.id),
    ).toEqual(["above"]);
  });

  it("keeps a chunk that only matches lexically", () => {
    const ranked = rankChunks("sourdough starter", query, [
      chunk("x", "n1", "Cooking", "the sourdough starter", vec(0.05, 1, 0)),
    ]);

    expect(ranked).toHaveLength(1);
    expect(ranked[0].lexical).toBe(1);
  });

  it("keeps one chunk per note by default", () => {
    const ranked = rankChunks("deployment", query, [
      chunk("a1", "n1", "Deploy", "deployment steps", vec(1, 0, 0)),
      chunk("a2", "n1", "Deploy", "deployment again", vec(0.9, 0.1, 0)),
      chunk("b1", "n2", "Deploy", "deployment notes", vec(0.8, 0.2, 0)),
    ]);

    expect(ranked.map((row) => row.noteId)).toEqual(["n1", "n2"]);
  });

  it("can keep several chunks per note when asked", () => {
    const ranked = rankChunks(
      "deployment",
      query,
      [
        chunk("a1", "n1", "Deploy", "deployment steps", vec(1, 0, 0)),
        chunk("a2", "n1", "Deploy", "deployment again", vec(0.9, 0.1, 0)),
      ],
      { perNote: 2 },
    );

    expect(ranked).toHaveLength(2);
  });

  it("respects the limit", () => {
    const chunks = Array.from({ length: 9 }, (_, index) =>
      chunk(`c${index}`, `n${index}`, "Deploy", "deployment", vec(1, 0, 0)),
    );

    expect(rankChunks("deployment", query, chunks, { limit: 3 })).toHaveLength(3);
  });

  it("does not crash on an empty index", () => {
    expect(rankChunks("deployment", query, [])).toEqual([]);
  });

  it("adds a small lexical boost to the score", () => {
    const [withKeyword] = rankChunks(
      "deployment",
      query,
      [chunk("a", "n1", "Deploy", "deployment steps", vec(0.5, 0.5, 0))],
      { minSemantic: 0.2 },
    );
    const [without] = rankChunks(
      "something else",
      query,
      [chunk("a", "n1", "Deploy", "deployment steps", vec(0.5, 0.5, 0))],
      { minSemantic: 0.2 },
    );

    expect(withKeyword.score).toBeGreaterThan(without.score);
  });
});
