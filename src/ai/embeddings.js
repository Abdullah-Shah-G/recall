let worker = null;
let nextId = 1;
const pending = new Map();
const progressListeners = new Set();

function failAll(message) {
  for (const request of pending.values()) {
    request.reject(new Error(message));
  }
  pending.clear();
}

function notifyProgress(progress) {
  for (const listener of progressListeners) {
    listener(progress);
  }
}

function getWorker() {
  if (worker) {
    return worker;
  }

  worker = new Worker(new URL("./embedder.worker.js", import.meta.url), {
    type: "module",
  });

  worker.addEventListener("message", (event) => {
    const message = event.data;

    if (message?.type === "progress") {
      notifyProgress(message.progress);
      return;
    }

    const request = pending.get(message?.id);
    if (!request) {
      return;
    }
    pending.delete(message.id);

    if (message.type === "error") {
      request.reject(new Error(message.message));
    } else {
      request.resolve(message.vectors);
    }
  });

  worker.addEventListener("error", (event) => {
    failAll(event.message || "The embedding model failed to load.");
    worker?.terminate();
    worker = null;
  });

  return worker;
}

export function onModelProgress(listener) {
  progressListeners.add(listener);
  return () => progressListeners.delete(listener);
}

export function embedTexts(texts) {
  if (!texts.length) {
    return Promise.resolve([]);
  }

  return new Promise((resolve, reject) => {
    const id = nextId;
    nextId += 1;
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ type: "embed", id, texts });
  });
}

export async function embedText(text) {
  const [vector] = await embedTexts([text]);
  return vector;
}
