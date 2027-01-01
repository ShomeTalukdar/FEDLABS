import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const settings: Record<string, string | null> = {};
vi.mock("@/lib/settings/store", () => ({
  getSetting: vi.fn(async (key: string) => settings[key] ?? null),
  getSettingWithDefault: vi.fn(
    async (key: string) =>
      settings[key] ?? (key === "OPENROUTER_MODEL" ? "anthropic/claude-sonnet-5.6" : null)
  ),
}));

import {
  OpenRouterStreamAccumulator,
  UnifyProviderError,
  buildOpenRouterRequestBody,
  createChatCompletion,
  mapOpenRouterHttpError,
  parseSseStream,
  streamChatCompletion,
  type UnifyStreamEvent,
} from "./openrouter";

const API_KEY = "sk-or-v1-supersecretkey1234567890";

/** A byte stream that emits the given string pieces as separate chunks. */
function streamOf(pieces: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const piece of pieces) controller.enqueue(encoder.encode(piece));
      controller.close();
    },
  });
}

/** Split a string into fixed-size pieces so chunk boundaries land mid-line. */
function shred(text: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

const sse = (obj: unknown) => `data: ${JSON.stringify(obj)}\n\n`;

const TOOL_STREAM =
  ": OPENROUTER PROCESSING\n\n" +
  sse({ model: "anthropic/claude-sonnet-5.6", choices: [{ delta: { content: "Let me " } }] }) +
  sse({ choices: [{ delta: { content: "check." } }] }) +
  sse({
    choices: [
      {
        delta: {
          tool_calls: [
            { index: 0, id: "call_a", type: "function", function: { name: "youtube_stats", arguments: "" } },
          ],
        },
      },
    ],
  }) +
  sse({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"chan' } }] } }] }) +
  sse({
    choices: [
      {
        delta: {
          tool_calls: [
            { index: 1, id: "call_b", type: "function", function: { name: "reddit_search", arguments: '{"q":' } },
          ],
        },
      },
    ],
  }) +
  sse({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'nelId":"UC1"}' } }] } }] }) +
  sse({ choices: [{ delta: { tool_calls: [{ index: 1, function: { arguments: '"saas"}' } }] } }] }) +
  sse({ choices: [{ delta: {}, finish_reason: "tool_calls" }], usage: { total_tokens: 42 } }) +
  "data: [DONE]\n\n";

const fetchMock = vi.fn();

beforeEach(() => {
  settings.OPENROUTER_API_KEY = API_KEY;
  settings.OPENROUTER_MODEL = null;
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("parseSseStream", () => {
  it("handles mid-line chunk boundaries, CRLF and comments", async () => {
    const raw = ": keepalive\r\n\r\ndata: {\"a\":1}\r\n\r\ndata: {\"b\":2}\n\ndata: [DONE]\n\n";
    const out: string[] = [];
    for await (const data of parseSseStream(streamOf(shred(raw, 3)))) out.push(data);
    expect(out).toEqual(['{"a":1}', '{"b":2}']);
  });
});

describe("OpenRouterStreamAccumulator", () => {
  it("reassembles interleaved tool-call fragments by index", async () => {
    const acc = new OpenRouterStreamAccumulator();
    const events: UnifyStreamEvent[] = [];
    for await (const data of parseSseStream(streamOf(shred(TOOL_STREAM, 7)))) {
      events.push(...acc.push(JSON.parse(data)));
    }

    const result = acc.result();
    expect(result.content).toBe("Let me check.");
    expect(result.finishReason).toBe("tool_calls");
    expect(result.model).toBe("anthropic/claude-sonnet-5.6");
    expect(result.usage).toEqual({ total_tokens: 42 });
    expect(result.toolCalls).toEqual([
      { id: "call_a", type: "function", function: { name: "youtube_stats", arguments: '{"channelId":"UC1"}' } },
      { id: "call_b", type: "function", function: { name: "reddit_search", arguments: '{"q":"saas"}' } },
    ]);
    expect(JSON.parse(result.toolCalls[0].function.arguments)).toEqual({ channelId: "UC1" });
    expect(events.filter((e) => e.type === "tool_call_started")).toHaveLength(2);
  });
});

describe("streamChatCompletion", () => {
  it("streams text deltas and ends with the reassembled result", async () => {
    fetchMock.mockResolvedValue(
      new Response(streamOf(shred(TOOL_STREAM, 11)), {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      })
    );

    const events: UnifyStreamEvent[] = [];
    for await (const event of streamChatCompletion({
      messages: [{ role: "user", content: "hi" }],
    })) {
      events.push(event);
    }

    const text = events
      .filter((e): e is Extract<UnifyStreamEvent, { type: "text_delta" }> => e.type === "text_delta")
      .map((e) => e.text)
      .join("");
    expect(text).toBe("Let me check.");
    const done = events.at(-1);
    expect(done?.type).toBe("done");
    if (done?.type === "done") expect(done.result.toolCalls).toHaveLength(2);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(init.headers).toMatchObject({
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
    });
    // Header must be a valid ByteString (fetch rejects code points > 0xFF)
    // that decodes as UTF-8 back to the human title.
    const title: string = init.headers["X-Title"];
    expect(() => new Headers({ "X-Title": title })).not.toThrow();
    expect(Buffer.from(title, "latin1").toString("utf8")).toBe("FED Labs \u2014 Unify");
    expect(init.headers["HTTP-Referer"]).toBeTruthy();
    const body = JSON.parse(init.body);
    expect(body.stream).toBe(true);
    expect(body.provider).toEqual({ require_parameters: true });
    expect(body.model).toBe("anthropic/claude-sonnet-5.6");
    expect(body.models).toEqual(["anthropic/claude-sonnet-5.6", "openai/gpt-5.4-mini"]);
  });
});

describe("buildOpenRouterRequestBody", () => {
  it("always enforces require_parameters, adds tools and caches the system prompt", () => {
    const body = buildOpenRouterRequestBody(
      {
        messages: [
          { role: "system", content: "You are Unify." },
          { role: "user", content: "hi" },
        ],
        tools: [
          { type: "function", function: { name: "t", description: "d", parameters: { type: "object", properties: {} } } },
        ],
        fallback: false,
      },
      "anthropic/claude-sonnet-5.6",
      false
    );
    expect(body.provider).toEqual({ require_parameters: true });
    expect(body.tool_choice).toBe("auto");
    expect(body.models).toBeUndefined();
    expect((body.messages as unknown[])[0]).toEqual({
      role: "system",
      content: [{ type: "text", text: "You are Unify.", cache_control: { type: "ephemeral" } }],
    });
  });
});

describe("error mapping", () => {
  it("maps 401 without leaking the key", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { message: `bad key ${API_KEY}` } }), { status: 401 })
    );
    const error = await createChatCompletion({
      messages: [{ role: "user", content: "hi" }],
    }).catch((e) => e);

    expect(error).toBeInstanceOf(UnifyProviderError);
    expect(error.code).toBe("unauthorized");
    expect(error.status).toBe(401);
    expect(error.message).not.toContain(API_KEY);
  });

  it("maps 429 as retriable with retry-after", () => {
    const error = mapOpenRouterHttpError(429, "{}", { retryAfter: "12" });
    expect(error.code).toBe("rate_limited");
    expect(error.retriable).toBe(true);
    expect(error.retryAfterSeconds).toBe(12);
  });

  it("maps 402 and 5xx", () => {
    expect(mapOpenRouterHttpError(402, "").code).toBe("payment_required");
    expect(mapOpenRouterHttpError(503, "").code).toBe("provider_unavailable");
    expect(mapOpenRouterHttpError(503, "").retriable).toBe(true);
  });

  it("redacts keys echoed in 400 messages", () => {
    const error = mapOpenRouterHttpError(
      400,
      JSON.stringify({ error: { message: "invalid header Bearer sk-or-v1-abc123" } }),
      { apiKey: API_KEY }
    );
    expect(error.code).toBe("bad_request");
    expect(error.message).not.toContain("sk-or-v1-abc123");
  });

  it("times out after 45 seconds", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError"))
          );
        })
    );

    const pending = createChatCompletion({
      messages: [{ role: "user", content: "hi" }],
    }).catch((e) => e);

    await vi.advanceTimersByTimeAsync(44_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    const error = await pending;
    expect(error).toBeInstanceOf(UnifyProviderError);
    expect(error.code).toBe("timeout");
  });

  it("reports not_configured when no key is set", async () => {
    settings.OPENROUTER_API_KEY = null;
    const error = await createChatCompletion({
      messages: [{ role: "user", content: "hi" }],
    }).catch((e) => e);
    expect(error.code).toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
