export const AI_STORAGE_KEY = "recall.ai.settings";
export const INDEX_DB_NAME = "recall-index";

export const DEFAULT_AI_SETTINGS = {
  baseUrl: "https://api.groq.com/openai/v1",
  model: "openai/gpt-oss-120b",
  fallbackModel: "openai/gpt-oss-20b",
  apiKey: "",
};

export const EMBEDDING_MODEL = "Xenova/bge-small-en-v1.5";

// bge retrieval models are trained with an instruction on the query side only.
export const EMBEDDING_QUERY_PREFIX =
  "Represent this sentence for searching relevant passages: ";

/**
 * Cosine floor for "this note actually matches". Calibrated with `npm run eval`
 * against the notes and questions in `evals/cases.json`: the weakest real match
 * scores ~0.52 and the loudest off-topic ~0.49 for this model. Re-run the eval
 * before changing it, and when switching models.
 */
export const RELEVANCE_FLOOR = 0.5;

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
      fallbackModel:
        typeof stored.fallbackModel === "string"
          ? stored.fallbackModel.trim()
          : DEFAULT_AI_SETTINGS.fallbackModel,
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
    fallbackModel: (settings.fallbackModel ?? "").trim(),
  };

  localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(safe));
  return safe;
}
