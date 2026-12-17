import { describe, expect, it } from "vitest";
import { searchNotes } from "./searchNotes.js";

const notes = [
  {
    _id: "deploy",
    title: "Deployment setup",
    createdAt: "2026-12-01T00:00:00.000Z",
    content:
      "We deploy the client to Vercel and the API to Railway. Rotate secrets before every redeploy.",
  },
  {
    _id: "sourdough",
    title: "Sourdough starter",
    createdAt: "2026-12-05T00:00:00.000Z",
    content:
      "Feed the starter twice a day with equal parts flour and water by weight.",
  },
  {
    _id: "interview",
    title: "Interview notes",
    createdAt: "2026-12-03T00:00:00.000Z",
    content:
      "Morrow interview: they care about retrieval quality and citations.",
  },
];

describe("searchNotes", () => {
  it("matches titles and content case-insensitively", () => {
    expect(searchNotes(notes, "SOURDOUGH").map((hit) => hit.noteId)).toEqual([
      "sourdough",
    ]);
    expect(searchNotes(notes, "vercel").map((hit) => hit.noteId)).toEqual([
      "deploy",
    ]);
  });

  it("handles natural-language questions by matching meaningful words", () => {
    expect(searchNotes(notes, "Where does the API run?").map((hit) => hit.noteId)).toEqual([
      "deploy",
    ]);
    expect(
      searchNotes(notes, "What did I write about sourdough?").map(
        (hit) => hit.noteId,
      ),
    ).toEqual(["sourdough"]);
  });

  it("ranks title matches above body-only matches", () => {
    const results = searchNotes(
      [
        {
          _id: "body",
          title: "Weekly log",
          createdAt: "2026-12-02T00:00:00.000Z",
          content: "Mentioned a deployment here.",
        },
        {
          _id: "title",
          title: "Deployment checklist",
          createdAt: "2026-12-01T00:00:00.000Z",
          content: "Nothing else.",
        },
      ],
      "deployment",
    );

    expect(results.map((hit) => hit.noteId)).toEqual(["title", "body"]);
  });

  it("sorts equal scores newest first", () => {
    const results = searchNotes(
      [
        {
          _id: "older",
          title: "Alpha",
          createdAt: "2026-12-01T00:00:00.000Z",
          content: "shared keyword",
        },
        {
          _id: "newer",
          title: "Beta",
          createdAt: "2026-12-09T00:00:00.000Z",
          content: "shared keyword",
        },
      ],
      "shared keyword",
    );

    expect(results.map((hit) => hit.noteId)).toEqual(["newer", "older"]);
  });

  it("prefers a focused match over a long note that only shares one word", () => {
    const results = searchNotes(
      [
        {
          _id: "focused",
          title: "Deployment setup",
          createdAt: "2026-12-01T00:00:00.000Z",
          content: "We deploy the API to Railway.",
        },
        {
          _id: "long",
          title: "Eval ideas",
          createdAt: "2026-12-09T00:00:00.000Z",
          content:
            "Keep a registry of prompt versions, run each against a fixed dataset, score with exact match or an LLM judge, then chart the results to catch regressions between versions.",
        },
      ],
      "Where does the API run?",
    );

    expect(results.map((hit) => hit.noteId)).toEqual(["focused", "long"]);
  });

  it("returns no results when nothing matches", () => {
    expect(searchNotes(notes, "weather in Osaka")).toEqual([]);
  });

  it("returns an empty list for blank queries or missing notes", () => {
    expect(searchNotes(notes, "   ")).toEqual([]);
    expect(searchNotes(undefined, "deploy")).toEqual([]);
  });

  it("builds a snippet around the match and marks truncated ends", () => {
    const content = `${"intro ".repeat(30)}treasure${" tail".repeat(30)}`;
    const [hit] = searchNotes(
      [
        {
          _id: "long",
          title: "Map",
          createdAt: "2026-12-01T00:00:00.000Z",
          content,
        },
      ],
      "treasure",
    );

    expect(hit.snippet).toContain("treasure");
    expect(hit.snippet.startsWith("…")).toBe(true);
    expect(hit.snippet.endsWith("…")).toBe(true);
    expect(hit.snippet.length).toBeLessThan(content.length);
  });

  it("falls back to a content preview when only the title matches", () => {
    const [hit] = searchNotes(
      [
        {
          _id: "title-only",
          title: "Deployment notes",
          createdAt: "2026-12-01T00:00:00.000Z",
          content: "Short body with no matching word.",
        },
      ],
      "deployment",
    );

    expect(hit.title).toBe("Deployment notes");
    expect(hit.snippet).toBe("Short body with no matching word.");
  });

  it("respects the limit and handles notes with missing fields", () => {
    const results = searchNotes(
      [
        { _id: "one", title: "Deploy one", content: "deploy" },
        { _id: "two", title: "Deploy two", content: "deploy" },
        { _id: "blank" },
      ],
      "deploy",
      { limit: 1 },
    );

    expect(results).toHaveLength(1);
    expect(searchNotes([{ _id: "blank" }], "anything")).toEqual([]);
  });
});
