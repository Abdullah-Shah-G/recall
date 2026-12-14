const LOG_KEY = "recall.ai.log";
const MAX_ENTRIES = 30;

export function readAskLog() {
  try {
    const stored = JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export function logAsk(entry) {
  const next = [{ ...entry, at: new Date().toISOString() }, ...readAskLog()].slice(
    0,
    MAX_ENTRIES,
  );

  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(next));
  } catch {
    // A full quota should never break asking a question.
  }

  return next;
}

export function clearAskLog() {
  localStorage.removeItem(LOG_KEY);
}
