import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./embeddings.js", () => ({
  embedTexts: vi.fn(async (texts) => texts.map(() => [1, 0, 0])),
}));

vi.mock("./vectorStore.js", () => {
  const state = { chunks: new Map(), notes: new Map() };

  return {
    __state: state,
    getNoteHashes: async () =>
      new Map([...state.notes].map(([noteId, meta]) => [noteId, meta.hash])),
    saveNoteChunks: async (chunks, meta) => {
      for (const [id, chunk] of [...state.chunks]) {
        if (chunk.noteId === meta.noteId) {
          state.chunks.delete(id);
        }
      }
      for (const chunk of chunks) {
        state.chunks.set(chunk.id, chunk);
      }
      state.notes.set(meta.noteId, meta);
    },
    deleteNote: async (noteId) => {
      for (const [id, chunk] of [...state.chunks]) {
        if (chunk.noteId === noteId) {
          state.chunks.delete(id);
        }
      }
      state.notes.delete(noteId);
    },
    clearIndex: async () => {
      state.chunks.clear();
      state.notes.clear();
    },
    getAllChunks: async () => [...state.chunks.values()],
    countChunks: async () => state.chunks.size,
  };
});

const { embedTexts } = await import("./embeddings.js");
const { __state } = await import("./vectorStore.js");
const { getIndexStatus, rebuildIndex, subscribeIndexStatus, syncIndex } = await import(
  "./indexer.js"
);

const note = (id, content, title = "A note") => ({
  _id: id,
  title,
  content,
  createdAt: "2026-01-01T00:00:00.000Z",
});

function chunkTexts(noteId) {
  return [...__state.chunks.values()]
    .filter((chunk) => chunk.noteId === noteId)
    .map((chunk) => chunk.text);
}

describe("syncIndex", () => {
  beforeEach(() => {
    __state.chunks.clear();
    __state.notes.clear();
    embedTexts.mockClear();
    embedTexts.mockImplementation(async (texts) => texts.map(() => [1, 0, 0]));
  });

  it("indexes every note that is not in the index yet", async () => {
    await syncIndex([note("a", "Alpha content"), note("b", "Beta content")]);

    expect([...__state.notes.keys()].sort()).toEqual(["a", "b"]);
    expect(chunkTexts("a")).toEqual(["Alpha content"]);
    expect(embedTexts).toHaveBeenCalledTimes(2);
    expect(getIndexStatus().state).toBe("ready");
  });

  it("splits a long note into several chunks under one note id", async () => {
    const long = Array.from(
      { length: 40 },
      (_, index) => `Sentence ${index} about deployment.`,
    ).join(" ");

    await syncIndex([note("a", long)]);

    expect(chunkTexts("a").length).toBeGreaterThan(1);
    expect(__state.notes.size).toBe(1);
  });

  it("does nothing when the notes have not changed", async () => {
    const notes = [note("a", "Alpha content")];
    await syncIndex(notes);
    embedTexts.mockClear();

    await syncIndex(notes);

    expect(embedTexts).not.toHaveBeenCalled();
    expect(getIndexStatus().state).toBe("ready");
  });

  it("re-embeds only the note that changed", async () => {
    await syncIndex([note("a", "Alpha content"), note("b", "Beta content")]);
    embedTexts.mockClear();

    await syncIndex([note("a", "Alpha content"), note("b", "Beta content, edited")]);

    expect(embedTexts).toHaveBeenCalledTimes(1);
    expect(chunkTexts("b")).toEqual(["Beta content, edited"]);
    expect(chunkTexts("a")).toEqual(["Alpha content"]);
  });

  it("drops notes that are no longer in the app", async () => {
    await syncIndex([note("a", "Alpha content"), note("b", "Beta content")]);

    await syncIndex([note("a", "Alpha content")]);

    expect([...__state.notes.keys()]).toEqual(["a"]);
    expect(chunkTexts("b")).toEqual([]);
  });

  it("drops a note whose body was emptied", async () => {
    await syncIndex([note("a", "Alpha content")]);
    embedTexts.mockClear();

    await syncIndex([note("a", "")]);

    expect(__state.notes.size).toBe(0);
    expect(embedTexts).not.toHaveBeenCalled();
  });

  it("titles untitled notes so a source card is never blank", async () => {
    await syncIndex([note("a", "Alpha content", "   ")]);

    const [chunk] = [...__state.chunks.values()];
    expect(chunk.title).toBe("Untitled note");
  });

  it("reuses the running sync instead of starting a second one", async () => {
    const notes = [note("a", "Alpha content")];

    const first = syncIndex(notes);
    const second = syncIndex(notes);

    expect(second).toBe(first);
    await first;
  });

  it("publishes checking, indexing and ready in order", async () => {
    const states = [];
    const unsubscribe = subscribeIndexStatus((status) => states.push(status.state));

    await syncIndex([note("a", "Alpha content")]);
    unsubscribe();

    expect(states).toContain("checking");
    expect(states).toContain("indexing");
    expect(states.at(-1)).toBe("ready");
  });

  it("reports an error and rejects when embedding fails", async () => {
    embedTexts.mockRejectedValueOnce(new Error("worker crashed"));

    await expect(syncIndex([note("a", "Alpha content")])).rejects.toThrow(
      "worker crashed",
    );
    expect(getIndexStatus()).toMatchObject({ state: "error", error: "worker crashed" });
  });

  it("recovers after a failed run", async () => {
    embedTexts.mockRejectedValueOnce(new Error("worker crashed"));
    await expect(syncIndex([note("a", "Alpha content")])).rejects.toThrow();

    await syncIndex([note("a", "Alpha content")]);

    expect(getIndexStatus().state).toBe("ready");
    expect(__state.notes.size).toBe(1);
  });
});

describe("rebuildIndex", () => {
  beforeEach(() => {
    __state.chunks.clear();
    __state.notes.clear();
    embedTexts.mockClear();
    embedTexts.mockImplementation(async (texts) => texts.map(() => [1, 0, 0]));
  });

  it("clears the index and embeds everything again", async () => {
    const notes = [note("a", "Alpha content"), note("b", "Beta content")];
    await syncIndex(notes);
    embedTexts.mockClear();

    await rebuildIndex(notes);

    expect(embedTexts).toHaveBeenCalledTimes(2);
    expect(__state.notes.size).toBe(2);
    expect(getIndexStatus().state).toBe("ready");
  });
});
