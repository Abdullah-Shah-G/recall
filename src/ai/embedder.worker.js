import { pipeline, env } from "@huggingface/transformers";
import { EMBEDDING_MODEL } from "./config.js";

// Fetch the model from the Hugging Face hub; never look for local files.
env.allowLocalModels = false;
env.useBrowserCache = true;

let extractorPromise = null;

function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", EMBEDDING_MODEL, {
      dtype: "q8",
      progress_callback: (progress) => {
        self.postMessage({ type: "progress", progress });
      },
    }).catch((error) => {
      extractorPromise = null;
      throw error;
    });
  }

  return extractorPromise;
}

self.addEventListener("message", async (event) => {
  const data = event.data;
  if (data?.type !== "embed") {
    return;
  }

  try {
    const extractor = await getExtractor();
    const output = await extractor(data.texts, {
      pooling: "mean",
      normalize: true,
    });

    self.postMessage({ type: "result", id: data.id, vectors: output.tolist() });
  } catch (error) {
    self.postMessage({
      type: "error",
      id: data.id,
      message: error?.message ?? String(error),
    });
  }
});
