import { describe, expect, it } from "vitest";
import casesFile from "../../evals/cases.json";
import { buildDemoNotes, demoNotesMissing } from "./demoNotes.js";

const byTitle = (notes) =>
  Object.fromEntries(notes.map((note) => [note.title, note.content]));

describe("buildDemoNotes", () => {
  it("produces notes the app can render", () => {
    const now = Date.UTC(2026, 2, 1);
    const notes = buildDemoNotes(now);

    expect(notes).toHaveLength(6);

    for (const note of notes) {
      expect(note._id).toMatch(/^demo-/);
      expect(note.title).toBeTruthy();
      expect(note.content.length).toBeGreaterThan(40);
      expect(Number.isNaN(Date.parse(note.createdAt))).toBe(false);
      expect(Date.parse(note.createdAt)).toBeLessThan(now);
    }
  });

  it("dates the notes apart from each other, oldest first", () => {
    const stamps = buildDemoNotes().map((note) => Date.parse(note.createdAt));

    expect([...stamps].sort((a, b) => a - b)).toEqual(stamps);
    expect(new Set(stamps).size).toBe(stamps.length);
  });

  it("matches the notes the retrieval eval runs against", () => {
    const demo = byTitle(buildDemoNotes());
    const evalNotes = byTitle(casesFile.notes);

    // Same wording, so a demo question gets the answer the eval measured.
    expect(Object.keys(demo).sort()).toEqual(Object.keys(evalNotes).sort());

    for (const [title, content] of Object.entries(evalNotes)) {
      expect(demo[title]).toBe(content);
    }
  });
});

describe("demoNotesMissing", () => {
  it("returns every demo note for an empty library", () => {
    expect(demoNotesMissing([])).toHaveLength(6);
    expect(demoNotesMissing()).toHaveLength(6);
  });

  it("returns nothing once the demo is loaded", () => {
    expect(demoNotesMissing(buildDemoNotes())).toEqual([]);
  });

  it("adds only what a partly seeded library is missing", () => {
    const existing = buildDemoNotes().slice(0, 4);
    const missing = demoNotesMissing(existing);

    expect(missing).toHaveLength(2);
    expect(missing.every((note) => note._id.startsWith("demo-"))).toBe(true);
    expect(existing.map((note) => note._id)).not.toContain(missing[0]._id);
  });

  it("ignores the visitor's own notes", () => {
    const mine = [{ _id: "abc", title: "Mine", content: "hello" }];

    expect(demoNotesMissing(mine)).toHaveLength(6);
  });
});
