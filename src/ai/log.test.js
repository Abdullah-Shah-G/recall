import { beforeEach, describe, expect, it } from "vitest";
import { clearAskLog, logAsk, readAskLog } from "./log";

function installStorage() {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
  };
  return data;
}

describe("ask log", () => {
  beforeEach(() => {
    installStorage();
  });

  it("starts empty", () => {
    expect(readAskLog()).toEqual([]);
  });

  it("stores the newest entry first and adds a timestamp", () => {
    logAsk({ question: "first" });
    const [entry] = logAsk({ question: "second" });

    expect(readAskLog().map((row) => row.question)).toEqual(["second", "first"]);
    expect(Number.isNaN(Date.parse(entry.at))).toBe(false);
  });

  it("keeps at most 30 entries", () => {
    for (let index = 0; index < 40; index += 1) {
      logAsk({ question: `question ${index}` });
    }

    const log = readAskLog();
    expect(log).toHaveLength(30);
    expect(log[0].question).toBe("question 39");
    expect(log.at(-1).question).toBe("question 10");
  });

  it("clears the log", () => {
    logAsk({ question: "anything" });
    clearAskLog();

    expect(readAskLog()).toEqual([]);
  });

  it("survives corrupt storage", () => {
    localStorage.setItem("recall.ai.log", "{not json");

    expect(readAskLog()).toEqual([]);
  });

  it("ignores a non-array payload", () => {
    localStorage.setItem("recall.ai.log", JSON.stringify({ nope: true }));

    expect(readAskLog()).toEqual([]);
  });
});
