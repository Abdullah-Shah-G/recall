export const AI_STORAGE_KEY = "recall.ai.settings";
export const INDEX_DB_NAME = "recall-index";

export const DEFAULT_AI_SETTINGS = {
  baseUrl: "https://api.groq.com/openai/v1",
  model: "llama-3.3-70b-versatile",
  apiKey: "",
};

export const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";

export function readAiSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(AI_STORAGE_KEY) ?? "null");
    if (!stored || typeof stored !== "object") {
      return { ...DEFAULT_AI_SETTINGS };
    }

    return {
      apiKey: typeof stored.apiKey === "string" ? stored.apiKey : "",
      baseUrl:
        typeof stored.baseUrl === "string" && stored.baseUrl.trim()
          ? stored.baseUrl.trim()
          : DEFAULT_AI_SETTINGS.baseUrl,
      model:
        typeof stored.model === "string" && stored.model.trim()
          ? stored.model.trim()
          : DEFAULT_AI_SETTINGS.model,
    };
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export function writeAiSettings(settings) {
  const safe = {
    apiKey: (settings.apiKey ?? "").trim(),
    baseUrl: (settings.baseUrl ?? "").trim() || DEFAULT_AI_SETTINGS.baseUrl,
    model: (settings.model ?? "").trim() || DEFAULT_AI_SETTINGS.model,
  };

  localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(safe));
  return safe;
}
