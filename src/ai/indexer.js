import { EMBEDDING_MODEL } from "./config.js";
import { chunkText } from "./chunk.js";
import { embedTexts } from "./embeddings.js";
import {
  clearIndex,
  deleteNote,
  getNoteHashes,
  saveNoteChunks,
} from "./vectorStore.js";

const BATCH_SIZE = 8;

const IDLE_STATUS = {
  state: "idle",
  done: 0,
  total: 0,
  message: "",
  error: "",
};

let status = IDLE_STATUS;
let activeRun = null;
let rerun = false;
let latestNotes = [];
const listeners = new Set();

function emit(patch) {
  status = { ...status, ...patch };
  for (const listener of listeners) {
    listener(status);
  }
}

export function getIndexStatus() {
  return status;
}

export function subscribeIndexStatus(listener) {
  listeners.add(listener);
  listener(status);
  return () => listeners.delete(listener);
}

function hashNote(note) {
  const text = `${EMBEDDING_MODEL}\u0000${note.title ?? ""}\u0000${note.content ?? ""}`;
  let hash = 2166136261;

  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return (hash >>> 0).toString(36);
}

async function embedAndStore(note, title, pieces, total) {
  const vectors = [];

  for (let index = 0; index < pieces.length; index += BATCH_SIZE) {
    const batch = pieces.slice(index, index + BATCH_SIZE);
    const embedded = await embedTexts(batch.map((piece) => `${title}\n${piece}`));
    vectors.push(...embedded);
  }

  const chunks = pieces.map((text, index) => ({
    id: `${note._id}:${index}`,
    noteId: note._id,
    title,
    text,
    chunkIndex: index,
    createdAt: note.createdAt,
    vector: Float32Array.from(vectors[index]),
  }));

  await saveNoteChunks(chunks, {
    noteId: note._id,
    hash: hashNote(note),
    updatedAt: new Date().toISOString(),
  });

  emit({ done: status.done + 1, total });
}

async function runSync(notes) {
  emit({ state: "checking", message: "Checking the indexâ€¦", error: "" });

  const hashes = await getNoteHashes();
  const liveIds = new Set(notes.map((note) => note._id));

  for (const noteId of hashes.keys()) {
    if (!liveIds.has(noteId)) {
      await deleteNote(noteId);
    }
  }

  const changed = notes.filter((note) => hashes.get(note._id) !== hashNote(note));

  if (!changed.length) {
    emit({ state: "ready", done: 0, total: 0, message: "" });
    return;
  }

  emit({
    state: "indexing",
    done: 0,
    total: changed.length,
    message: `Indexing ${changed.length} ${changed.length === 1 ? "note" : "notes"}â€¦`,
  });

  for (const note of changed) {
    const pieces = chunkText(note.content);
    const title = (note.title ?? "").trim() || "Untitled note";

    if (!pieces.length) {
      await deleteNote(note._id);
      emit({ done: status.done + 1, total: changed.length });
      continue;
    }

    emit({ message: `Embedding â€œ${title}â€â€¦` });
    await embedAndStore(note, title, pieces, changed.length);
  }

  emit({
    state: "ready",
    total: changed.length,
    message: "",
  });
}

/**
 * Incrementally keeps the local index in step with the notes. Safe to call on
 * every store change: unchanged notes are skipped by content hash.
 */
export function syncIndex(notes) {
  latestNotes = notes;

  if (activeRun) {
    rerun = true;
    return activeRun;
  }

  activeRun = (async () => {
    try {
      do {
        rerun = false;
        await runSync(latestNotes);
      } while (rerun);
    } catch (error) {
      emit({
        state: "error",
        error: error?.message ?? String(error),
        message: "",
      });
      throw error;
    } finally {
      activeRun = null;
    }
  })();

  return activeRun;
}

export async function rebuildIndex(notes) {
  await clearIndex();
  status = IDLE_STATUS;
  return syncIndex(notes);
}
