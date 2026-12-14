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
 * Errors carry a short machine code before the colon so the UI can explain them.
 * `status` and `retryable`/`fallback` let the stream loop decide what to do next
 * without parsing the message back apart.
 */
function providerError(code, detail, { status = 0, retryable = false, fallback = false } = {}) {
  const error = new Error(`${code}: ${detail}`);
  error.status = status;
  error.retryable = retryable;
  error.fallback = fallback;
  return error;
}

function classifyResponse(status, detail) {
  if (status === 401 || status === 403) {
    return providerError("AUTH", detail, { status });
  }

  if (status === 429) {
    return providerError("RATE", detail || "Rate limit reached.", {
      status,
      retryable: true,
      fallback: true,
    });
  }

  // An unknown or unauthorised model is worth trying the next model for, but a
  // bad request (malformed messages, bad parameter) will fail everywhere.
  const modelProblem = /model/i.test(detail);
  if (status === 404 || (status === 400 && modelProblem)) {
    return providerError("PROVIDER", detail, { status, fallback: true });
  }

  return providerError("PROVIDER", detail || `HTTP ${status}`, {
    status,
    retryable: status >= 500,
    fallback: status >= 500,
  });
}

function abortableDelay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function* readStream(response, onUsage) {
  if (!response.body) {
    throw providerError("PROVIDER", "The provider returned an empty response.", {
      status: response.status,
      retryable: true,
      fallback: true,
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    for (;;) {
      let chunk;
      try {
        chunk = await reader.read();
      } catch (error) {
        if (error?.name === "AbortError") {
          throw error;
        }
        // The connection dropped while streaming: text already shown stays, and
        // the caller reports the failure rather than silently retrying.
        throw providerError(
          "NETWORK",
          "The connection to the provider dropped before the answer finished.",
          { retryable: true, fallback: true },
        );
      }

      const { value, done } = chunk;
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

function buildBody(model, messages) {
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

  return body;
}

async function openStream({ apiKey, baseUrl, model, messages, signal }) {
  const body = buildBody(model, messages);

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
    throw providerError(
      "NETWORK",
      "Couldn't reach the provider. Check your connection, or use an OpenAI-compatible endpoint that allows browser requests.",
      { retryable: true, fallback: true },
    );
  }

  if (!response.ok) {
    throw classifyResponse(response.status, await readErrorDetail(response));
  }

  return response;
}

/**
 * Streams an OpenAI-compatible chat completion. Yields text deltas.
 *
 * `models` is tried in order for failures that another model could survive
 * (unknown model, rate limit, provider outage), with a couple of backoff
 * retries per model. Nothing is retried once text has been shown, because
 * restarting would duplicate the answer the user is already reading.
 */
export async function* streamAnswer({
  apiKey,
  baseUrl,
  models,
  model,
  messages,
  signal,
  onUsage,
  onModel,
  retryDelayMs = 700,
  retries = 2,
}) {
  if (!apiKey) {
    throw new Error("MISSING_KEY:");
  }

  const candidates = (models ?? [model]).map((name) => (name ?? "").trim()).filter(Boolean);

  if (!candidates.length) {
    throw new Error("MISSING_KEY:");
  }

  let lastError = null;

  for (const candidate of candidates) {
    let attempt = 0;

    for (;;) {
      let started = false;

      try {
        const response = await openStream({
          apiKey,
          baseUrl,
          model: candidate,
          messages,
          signal,
        });

        onModel?.(candidate);

        for await (const delta of readStream(response, onUsage)) {
          started = true;
          yield delta;
        }

        return;
      } catch (error) {
        if (error?.name === "AbortError") {
          throw error;
        }

        lastError = error;

        // Text is already on screen: surface the failure instead of starting
        // over with a different model or a retry.
        if (started) {
          throw error;
        }

        if (error?.retryable && attempt < retries) {
          attempt += 1;
          await abortableDelay(retryDelayMs * attempt, signal);
          continue;
        }

        if (error?.fallback) {
          break;
        }

        throw error;
      }
    }
  }

  throw lastError ?? providerError("PROVIDER", "No model answered.");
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
