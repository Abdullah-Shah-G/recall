import { afterEach, describe, expect, it, vi } from "vitest";
import { describeAiError, streamAnswer } from "./chat";

const encoder = new TextEncoder();

function sseBody(chunks) {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

function delta(text) {
  return `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`;
}

function usageBody(usage) {
  return `data: ${JSON.stringify({ choices: [], usage })}\n\n`;
}

function streamResponse(chunks) {
  return new Response(sseBody(chunks), {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

function errorResponse(status, message) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function stubFetch(handler) {
  const calls = [];
  const fetchMock = vi.fn(async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ url, body, headers: init?.headers });
    return handler({ url, body, call: calls.length });
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

async function collect(options) {
  const text = [];
  let usage = null;
  let model = null;

  for await (const piece of streamAnswer({
    apiKey: "test-key",
    baseUrl: "http://localhost:8787/v1",
    messages: [{ role: "user", content: "hi" }],
    retryDelayMs: 0,
    onUsage: (value) => {
      usage = value;
    },
    onModel: (value) => {
      model = value;
    },
    ...options,
  })) {
    text.push(piece);
  }

  return { text: text.join(""), usage, model };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("streamAnswer", () => {
  it("yields deltas in order and reports usage and the model used", async () => {
    stubFetch(() =>
      streamResponse([delta("The client "), delta("is on Vercel [1]."), usageBody({ total_tokens: 42 })]),
    );

    const result = await collect({ model: "test-model" });

    expect(result.text).toBe("The client is on Vercel [1].");
    expect(result.usage).toEqual({ total_tokens: 42 });
    expect(result.model).toBe("test-model");
  });

  it("retries a rate limit before giving up", async () => {
    const calls = stubFetch(({ call }) =>
      call <= 2
        ? errorResponse(429, "Rate limit reached")
        : streamResponse([delta("Finally.")]),
    );

    const result = await collect({ model: "retry-model", retries: 2 });

    expect(calls).toHaveLength(3);
    expect(result.text).toBe("Finally.");
  });

  it("gives up after the retry budget is spent", async () => {
    const calls = stubFetch(() => errorResponse(503, "Unavailable"));

    await expect(collect({ model: "down-model", retries: 2 })).rejects.toThrow(
      /^PROVIDER:/,
    );
    expect(calls).toHaveLength(3);
  });

  it("falls back to the next model when the first is unknown", async () => {
    const calls = stubFetch(({ body }) =>
      body.model === "missing"
        ? errorResponse(404, "The model `missing` does not exist")
        : streamResponse([delta("From the fallback.")]),
    );

    const result = await collect({ models: ["missing", "fallback"] });

    expect(calls.map((call) => call.body.model)).toEqual(["missing", "fallback"]);
    expect(result.text).toBe("From the fallback.");
    expect(result.model).toBe("fallback");
  });

  it("does not retry or fall back on a bad key", async () => {
    const calls = stubFetch(() => errorResponse(401, "Invalid API Key"));

    await expect(collect({ models: ["a", "b"] })).rejects.toThrow(/^AUTH:/);
    expect(calls).toHaveLength(1);
  });

  it("does not fall back on a plain bad request", async () => {
    const calls = stubFetch(() => errorResponse(400, "messages: field required"));

    await expect(collect({ models: ["a", "b"] })).rejects.toThrow(/^PROVIDER:/);
    expect(calls).toHaveLength(1);
  });

  it("reports a dropped connection instead of restarting mid-answer", async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(delta("Partial ")));
        // Let the consumer read the queued text before the socket dies.
        setTimeout(() => controller.error(new Error("socket closed")), 10);
      },
    });
    const calls = stubFetch(
      () => new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } }),
    );

    const seen = [];
    const error = await (async () => {
      try {
        for await (const piece of streamAnswer({
          apiKey: "test-key",
          baseUrl: "http://localhost:8787/v1",
          models: ["a", "b"],
          messages: [],
          retryDelayMs: 0,
        })) {
          seen.push(piece);
        }
        return null;
      } catch (caught) {
        return caught;
      }
    })();

    expect(seen).toEqual(["Partial "]);
    expect(error.message).toMatch(/^NETWORK:/);
    expect(calls).toHaveLength(1);
  });

  it("asks for a missing key before touching the network", async () => {
    const calls = stubFetch(() => streamResponse([delta("nope")]));

    await expect(collect({ apiKey: "", model: "a" })).rejects.toThrow(/^MISSING_KEY:/);
    expect(calls).toHaveLength(0);
  });

  it("requests low reasoning effort for gpt-oss models only", async () => {
    const calls = stubFetch(() => streamResponse([delta("ok")]));

    await collect({ model: "openai/gpt-oss-120b" });
    await collect({ model: "some-other-model" });

    expect(calls[0].body.reasoning_effort).toBe("low");
    expect(calls[1].body.reasoning_effort).toBeUndefined();
  });

  it("asks Groq and OpenAI for usage on the stream, and nobody else", async () => {
    const calls = stubFetch(() => streamResponse([delta("ok")]));

    await collect({ model: "m", baseUrl: "https://api.groq.com/openai/v1" });
    await collect({ model: "m", baseUrl: "https://api.openai.com/v1" });
    await collect({ model: "m", baseUrl: "http://localhost:8080/v1" });

    expect(calls[0].body.stream_options).toEqual({ include_usage: true });
    expect(calls[1].body.stream_options).toEqual({ include_usage: true });
    expect(calls[2].body.stream_options).toBeUndefined();
  });

  it("posts the key as a bearer token to the chat completions endpoint", async () => {
    const calls = stubFetch(() => streamResponse([delta("ok")]));

    await collect({ model: "m", baseUrl: "http://localhost:8787/v1/" });

    expect(calls[0].url).toBe("http://localhost:8787/v1/chat/completions");
    expect(calls[0].headers.Authorization).toBe("Bearer test-key");
  });

  it("accepts a base URL that already ends in the endpoint", async () => {
    const calls = stubFetch(() => streamResponse([delta("ok")]));

    await collect({ model: "m", baseUrl: "http://x.test/v1/chat/completions" });

    expect(calls[0].url).toBe("http://x.test/v1/chat/completions");
  });

  it("reports an unreachable provider as a network error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));

    await expect(collect({ model: "m", retries: 0 })).rejects.toThrow(/^NETWORK:/);
  });

  it("ignores malformed stream lines and keeps the good ones", async () => {
    stubFetch(() =>
      streamResponse([
        "event: ping\n\n",
        "data: not json\n\n",
        ": comment\n\n",
        delta("Kept."),
        "data: [DONE]\n\n",
      ]),
    );

    const result = await collect({ model: "m" });

    expect(result.text).toBe("Kept.");
  });
});

describe("describeAiError", () => {
  it("explains a missing key, bad key and rate limit", () => {
    expect(describeAiError(new Error("MISSING_KEY:"))).toMatch(/Add an API key/);
    expect(describeAiError(new Error("AUTH: Invalid API Key"))).toMatch(/rejected/);
    expect(describeAiError(new Error("RATE: slow down"))).toMatch(/rate limiting/);
  });

  it("passes provider detail through", () => {
    expect(describeAiError(new Error("PROVIDER: model overloaded"))).toBe(
      "model overloaded",
    );
    expect(describeAiError(new Error("NETWORK: offline"))).toBe("offline");
  });

  it("falls back to the raw message for unknown shapes", () => {
    expect(describeAiError(new Error("boom"))).toBe("boom");
    expect(describeAiError(new Error(""))).toBe("Something went wrong. Try again.");
  });
});
