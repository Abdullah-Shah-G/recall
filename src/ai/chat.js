function endpointFor(baseUrl) {
  const trimmed = (baseUrl || "").trim().replace(/\/+$/, "");
  return trimmed.endsWith("/chat/completions")
    ? trimmed
    : `${trimmed}/chat/completions`;
}

async function readErrorDetail(response) {
  try {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text);
      return parsed?.error?.message ?? text.slice(0, 240);
    } catch {
      return text.slice(0, 240) || response.statusText;
    }
  } catch {
    return response.statusText || `HTTP ${response.status}`;
  }
}

/**
 * Streams an OpenAI-compatible chat completion. Yields text deltas.
 * Errors carry a short machine code before the colon so the UI can explain them.
 */
export async function* streamAnswer({
  apiKey,
  baseUrl,
  model,
  messages,
  signal,
  onUsage,
}) {
  if (!apiKey) {
    throw new Error("MISSING_KEY:");
  }

  const body = {
    model,
    messages,
    temperature: 0.2,
    max_tokens: 1024,
    stream: true,
  };

  // Reasoning models spend part of the budget thinking before they answer, so
  // ask for the shortest think: this is retrieval-grounded question answering,
  // not open-ended problem solving.
  if (/gpt-oss/i.test(model)) {
    body.reasoning_effort = "low";
  }

  // Groq and OpenAI can report token usage on the final streamed chunk.
  if (baseUrl.includes("groq.com") || baseUrl.includes("openai.com")) {
    body.stream_options = { include_usage: true };
  }

  let response;
  try {
    response = await fetch(endpointFor(baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    throw new Error(
      "NETWORK: Couldn't reach the provider. Check your connection, or use an OpenAI-compatible endpoint that allows browser requests.",
      { cause: error },
    );
  }

  if (!response.ok) {
    const detail = await readErrorDetail(response);
    if (response.status === 401 || response.status === 403) {
      throw new Error(`AUTH: ${detail}`);
    }
    if (response.status === 429) {
      throw new Error("RATE: Rate limit reached.");
    }
    throw new Error(`PROVIDER: ${detail}`);
  }

  if (!response.body) {
    throw new Error("PROVIDER: The provider returned an empty response.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) {
          continue;
        }

        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") {
          continue;
        }

        let parsed;
        try {
          parsed = JSON.parse(payload);
        } catch {
          continue;
        }

        const delta = parsed?.choices?.[0]?.delta?.content;
        if (delta) {
          yield delta;
        }

        if (parsed?.usage && onUsage) {
          onUsage(parsed.usage);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export function describeAiError(error) {
  const message = error?.message ?? String(error);
  const separator = message.indexOf(":");
  const code = separator >= 0 ? message.slice(0, separator) : "";
  const detail = separator >= 0 ? message.slice(separator + 1).trim() : message;

  switch (code) {
    case "MISSING_KEY":
      return "Add an API key in Settings before asking.";
    case "AUTH":
      return detail
        ? `The provider rejected the key: ${detail}`
        : "The provider rejected that API key. Check it in Settings.";
    case "RATE":
      return "The provider is rate limiting. Wait a few seconds and try again.";
    case "NETWORK":
      return detail || "Couldn't reach the provider.";
    case "PROVIDER":
      return detail || "The provider returned an error.";
    default:
      return detail || "Something went wrong. Try again.";
  }
}
