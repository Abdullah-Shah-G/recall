import { INDEX_DB_NAME } from "./config.js";

let databasePromise = null;

function openDatabase() {
  if (databasePromise) {
    return databasePromise;
  }

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(INDEX_DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains("chunks")) {
        const chunks = db.createObjectStore("chunks", { keyPath: "id" });
        chunks.createIndex("noteId", "noteId", { unique: false });
      }

      if (!db.objectStoreNames.contains("notes")) {
        db.createObjectStore("notes", { keyPath: "noteId" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Could not open the local index."));
  });

  return databasePromise;
}

function deleteChunksForNote(chunkStore, noteId) {
  const cursorRequest = chunkStore
    .index("noteId")
    .openKeyCursor(IDBKeyRange.only(noteId));

  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (!cursor) {
      return;
    }
    chunkStore.delete(cursor.primaryKey);
    cursor.continue();
  };
}

export async function getNoteHashes() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const request = db.transaction("notes", "readonly").objectStore("notes").getAll();
    request.onsuccess = () => {
      resolve(new Map(request.result.map((row) => [row.noteId, row.hash])));
    };
    request.onerror = () => reject(request.error);
  });
}

export async function saveNoteChunks(chunks, meta) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(["chunks", "notes"], "readwrite");
    const chunkStore = tx.objectStore("chunks");
    const notesStore = tx.objectStore("notes");

    // Delete first, then add the new chunks from the cursor's completion
    // callback. Queueing the puts up front lets the cursor's deletes run last,
    // which would silently erase the fresh chunks.
    const cursorRequest = chunkStore
      .index("noteId")
      .openKeyCursor(IDBKeyRange.only(meta.noteId));

    cursorRequest.onerror = () => reject(cursorRequest.error);
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;

      if (cursor) {
        chunkStore.delete(cursor.primaryKey);
        cursor.continue();
        return;
      }

      for (const chunk of chunks) {
        chunkStore.put(chunk);
      }
      notesStore.put(meta);
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function deleteNote(noteId) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(["chunks", "notes"], "readwrite");
    deleteChunksForNote(tx.objectStore("chunks"), noteId);
    tx.objectStore("notes").delete(noteId);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getAllChunks() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const request = db.transaction("chunks", "readonly").objectStore("chunks").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function countChunks() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const request = db.transaction("chunks", "readonly").objectStore("chunks").count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function clearIndex() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(["chunks", "notes"], "readwrite");
    tx.objectStore("chunks").clear();
    tx.objectStore("notes").clear();

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
