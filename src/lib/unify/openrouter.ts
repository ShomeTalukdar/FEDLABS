import "server-only";

import { getSetting, getSettingWithDefault } from "@/lib/settings/store";

import type { OpenRouterToolDefinition } from "./registry";

/**
 * Zero-dependency OpenRouter client for Unify.
 *
 * A direct `fetch` against the OpenAI-compatible chat completions endpoint:
 * the request body is visible right here, which matters because it carries
 * the founder's workspace data to a third party.
 *
 * Guarantees:
 * - `provider.require_parameters: true` is ALWAYS sent, so OpenRouter never
 *   routes to a provider that would silently ignore `tools`.
 * - Requests abort after 45s (streams: 45s without a chunk).
 * - Errors are mapped to `UnifyProviderError` with a stable `code`; messages
 *   are redacted and never contain the API key.
 */

export const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_OPENROUTER_MODEL = "anthropic/claude-sonnet-5.6";
export const FALLBACK_OPENROUTER_MODEL = "openai/gpt-5.4-mini";
export const OPENROUTER_TIMEOUT_MS = 45_000;
const APP_TITLE = "FED Labs — Unify";

/**
 * HTTP header values must be ByteStrings (code points <= 0xFF); a raw em-dash
 * makes fetch throw. Send the UTF-8 bytes as a latin1 string, which is what
 * arrives on the wire and what OpenRouter decodes back to "FED Labs — Unify".
 */
export function toHeaderByteString(value: string): string {
  return Buffer.from(value, "utf8").toString("latin1");
}

// --- Wire types --------------------------------------------------------------

export interface OpenRouterToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface OpenRouterTextPart {
  type: "text";
  text: string;
  cache_control?: { type: "ephemeral" };
}

export type OpenRouterMessage =
  | { role: "system"; content: string | OpenRouterTextPart[] }
  | { role: "user"; content: string | OpenRouterTextPart[] }
  | { role: "assistant"; content: string | null; tool_calls?: OpenRouterToolCall[] }
  | { role: "tool"; content: string; tool_call_id: string; name?: string };

export type OpenRouterToolChoice =
  | "auto"
  | "none"
  | "required"
  | { type: "function"; function: { name: string } };

export interface OpenRouterUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  [key: string]: unknown;
}

export interface ChatCompletionOptions {
  messages: OpenRouterMessage[];
  tools?: OpenRouterToolDefinition[];
  toolChoice?: OpenRouterToolChoice;
  /** Overrides the configured model for this call. */
  model?: string;
  /**
   * Fallback models tried by OpenRouter if the primary fails. `true` (default)
   * uses FALLBACK_OPENROUTER_MODEL; `false` disables; an array is explicit.
   */
  fallback?: boolean | string[];
  temperature?: number;
  maxTokens?: number;
  parallelToolCalls?: boolean;
  /** Mark the system prompt cacheable (Anthropic cache_control). Default true. */
  cacheSystemPrompt?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ChatCompletionResult {
  content: string;
  toolCalls: OpenRouterToolCall[];
  finishReason: string | null;
  /** Model OpenRouter actually used (may be a fallback). */
  model: string | null;
  usage: OpenRouterUsage | null;
}

export type UnifyStreamEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_call_started"; index: number; id: string; name: string }
  | { type: "done"; result: ChatCompletionResult };

// --- Errors ------------------------------------------------------------------

export type UnifyProviderErrorCode =
  | "not_configured"
  | "bad_request"
  | "unauthorized"
  | "payment_required"
  | "model_unavailable"
  | "rate_limited"
  | "provider_unavailable"
  | "timeout"
  | "aborted"
  | "network"
  | "invalid_response";

export class UnifyProviderError extends Error {
  constructor(
    public readonly code: UnifyProviderErrorCode,
    message: string,
    public readonly status: number = 0,
    public readonly retriable: boolean = false,
    public readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "UnifyProviderError";
  }
}

/** Strip anything that looks like a credential from text bound for logs/clients. */
export function redactSecrets(text: string, apiKey?: string | null): string {
  let out = text;
  if (apiKey) out = out.split(apiKey).join("[redacted]");
  return out
    .replace(/sk-or-[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .slice(0, 300);
}

function extractUpstreamMessage(body: string): string | null {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: unknown } };
    return typeof parsed.error?.message === "string" ? parsed.error.message : null;
  } catch {
    return null;
  }
}

/** Map an HTTP failure from OpenRouter into a typed, redacted error. */
export function mapOpenRouterHttpError(
  status: number,
  body: string,
  options: { apiKey?: string | null; retryAfter?: string | null } = {}
): UnifyProviderError {
  const upstream = extractUpstreamMessage(body);
  const detail = upstream ? `: ${redactSecrets(upstream, options.apiKey)}` : "";

  switch (true) {
    case status === 401 || status === 403:
      return new UnifyProviderError(
        "unauthorized",
        "OpenRouter rejected the API key. Check OPENROUTER_API_KEY in Settings.",
        status
      );
    case status === 402:
      return new UnifyProviderError(
        "payment_required",
        "OpenRouter account has insufficient credits. Add credits at openrouter.ai.",
        status
      );
    case status === 404:
      return new UnifyProviderError(
        "model_unavailable",
        `The configured OpenRouter model is unavailable${detail}`,
        status
      );
    case status === 408:
      return new UnifyProviderError("timeout", "OpenRouter timed out.", status, true);
    case status === 429: {
      const seconds = Number(options.retryAfter);
      return new UnifyProviderError(
        "rate_limited",
        "OpenRouter rate limit reached. Try again shortly.",
        status,
        true,
        Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
      );
    }
    case status >= 500:
      return new UnifyProviderError(
        "provider_unavailable",
        "The AI provider is temporarily unavailable. Try again shortly.",
        status,
        true
      );
    default:
      return new UnifyProviderError(
        "bad_request",
        `OpenRouter rejected the request${detail}`,
        status
      );
  }
}

/** Errors delivered inside a 200 response or SSE stream (`{ error: {...} }`). */
function mapInlineError(error: unknown, apiKey: string): UnifyProviderError {
  const e = (error ?? {}) as { code?: unknown; message?: unknown };
  const status = typeof e.code === "number" ? e.code : 502;
  return mapOpenRouterHttpError(
    status,
    JSON.stringify({ error: { message: typeof e.message === "string" ? e.message : "" } }),
    { apiKey }
  );
}

// --- Config ------------------------------------------------------------------

export interface OpenRouterConfig {
  apiKey: string;
  model: string;
}

export async function hasOpenRouterKey(): Promise<boolean> {
  return Boolean(await getSetting("OPENROUTER_API_KEY"));
}

export async function getOpenRouterConfig(): Promise<OpenRouterConfig> {
  const apiKey = await getSetting("OPENROUTER_API_KEY");
  if (!apiKey) {
    throw new UnifyProviderError(
      "not_configured",
      "OPENROUTER_API_KEY is not set. Add it in Settings or .env.local."
    );
  }
  const model =
    (await getSettingWithDefault("OPENROUTER_MODEL")) || DEFAULT_OPENROUTER_MODEL;
  return { apiKey, model };
}

// --- Request building --------------------------------------------------------

function applyPromptCaching(messages: OpenRouterMessage[]): OpenRouterMessage[] {
  // Cache the LAST system message (the big stable prompt). Anthropic honours
  // cache_control; providers with automatic caching ignore the marker.
  let lastSystem = -1;
  messages.forEach((m, i) => {
    if (m.role === "system") lastSystem = i;
  });
  if (lastSystem < 0) return messages;

  return messages.map((m, i) => {
    if (i !== lastSystem || m.role !== "system") return m;
    const parts: OpenRouterTextPart[] =
      typeof m.content === "string" ? [{ type: "text", text: m.content }] : [...m.content];
    if (parts.length === 0) return m;
    const last = parts[parts.length - 1];
    parts[parts.length - 1] = { ...last, cache_control: { type: "ephemeral" } };
    return { role: "system", content: parts };
  });
}

export function buildOpenRouterRequestBody(
  options: ChatCompletionOptions,
  configuredModel: string,
  stream: boolean
): Record<string, unknown> {
  const model = options.model || configuredModel;

  const fallbackList =
    options.fallback === false
      ? []
      : Array.isArray(options.fallback)
        ? options.fallback
        : [FALLBACK_OPENROUTER_MODEL];
  const models = [...new Set([model, ...fallbackList])];

  const body: Record<string, unknown> = {
    model,
    messages:
      options.cacheSystemPrompt === false
        ? options.messages
        : applyPromptCaching(options.messages),
    stream,
    // Never let OpenRouter pick a provider that drops tools/tool_choice.
    provider: { require_parameters: true },
  };

  if (models.length > 1) body.models = models;
  if (options.tools && options.tools.length > 0) {
    body.tools = options.tools;
    body.tool_choice = options.toolChoice ?? "auto";
    if (options.parallelToolCalls !== undefined) {
      body.parallel_tool_calls = options.parallelToolCalls;
    }
  }
  if (options.temperature !== undefined) body.temperature = options.temperature;
  if (options.maxTokens !== undefined) body.max_tokens = options.maxTokens;
  if (stream) body.usage = { include: true };

  return body;
}

export function buildOpenRouterHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001",
    "X-Title": toHeaderByteString(APP_TITLE),
  };
}

// --- Timeout / abort ---------------------------------------------------------

interface Deadline {
  signal: AbortSignal;
  /** Restart the countdown (used per stream chunk). */
  bump(): void;
  clear(): void;
  timedOut(): boolean;
}

function createDeadline(ms: number, external?: AbortSignal): Deadline {
  const controller = new AbortController();
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const arm = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      expired = true;
      controller.abort();
    }, ms);
  };
  arm();

  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }

  return {
    signal: controller.signal,
    bump: arm,
    clear() {
      if (timer) clearTimeout(timer);
      external?.removeEventListener("abort", onExternalAbort);
    },
    timedOut: () => expired,
  };
}

function abortError(deadline: Deadline, ms: number): UnifyProviderError {
  return deadline.timedOut()
    ? new UnifyProviderError(
        "timeout",
        `OpenRouter did not respond within ${Math.round(ms / 1000)} seconds.`,
        0,
        true
      )
    : new UnifyProviderError("aborted", "The request was cancelled.");
}

async function send(
  body: Record<string, unknown>,
  apiKey: string,
  deadline: Deadline,
  timeoutMs: number
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(OPENROUTER_ENDPOINT, {
      method: "POST",
      headers: buildOpenRouterHeaders(apiKey),
      body: JSON.stringify(body),
      signal: deadline.signal,
      cache: "no-store",
    });
  } catch {
    if (deadline.signal.aborted) throw abortError(deadline, timeoutMs);
    throw new UnifyProviderError(
      "network",
      "Could not reach OpenRouter. Check the network connection.",
      0,
      true
    );
  }

  if (!response.ok) {
    let text = "";
    try {
      text = await response.text();
    } catch {
      // ignore - status alone is enough to map
    }
    throw mapOpenRouterHttpError(response.status, text, {
      apiKey,
      retryAfter: response.headers.get("retry-after"),
    });
  }

  return response;
}

// --- Non-streaming -----------------------------------------------------------

interface CompletionChoice {
  message?: {
    content?: string | null;
    tool_calls?: OpenRouterToolCall[];
  };
  finish_reason?: string | null;
}

export async function createChatCompletion(
  options: ChatCompletionOptions
): Promise<ChatCompletionResult> {
  const { apiKey, model } = await getOpenRouterConfig();
  const timeoutMs = options.timeoutMs ?? OPENROUTER_TIMEOUT_MS;
  const deadline = createDeadline(timeoutMs, options.signal);

  try {
    const response = await send(
      buildOpenRouterRequestBody(options, model, false),
      apiKey,
      deadline,
      timeoutMs
    );

    let json: {
      choices?: CompletionChoice[];
      model?: string;
      usage?: OpenRouterUsage;
      error?: unknown;
    };
    try {
      json = await response.json();
    } catch {
      if (deadline.signal.aborted) throw abortError(deadline, timeoutMs);
      throw new UnifyProviderError("invalid_response", "OpenRouter returned invalid JSON.", 502);
    }

    if (json.error) throw mapInlineError(json.error, apiKey);

    const choice = json.choices?.[0];
    if (!choice) {
      throw new UnifyProviderError("invalid_response", "OpenRouter returned no choices.", 502);
    }

    return {
      content: choice.message?.content ?? "",
      toolCalls: (choice.message?.tool_calls ?? []).map((call, i) => ({
        id: call.id || `call_${i}`,
        type: "function",
        function: {
          name: call.function?.name ?? "",
          arguments: call.function?.arguments ?? "",
        },
      })),
      finishReason: choice.finish_reason ?? null,
      model: json.model ?? null,
      usage: json.usage ?? null,
    };
  } finally {
    deadline.clear();
  }
}

// --- Streaming ---------------------------------------------------------------

/**
 * Parse a Server-Sent Events byte stream into `data:` payloads. Handles
 * chunk boundaries anywhere (mid-line, mid-UTF-8 sequence), CRLF, multi-line
 * data fields, and `:` comment keep-alives (OpenRouter sends
 * ": OPENROUTER PROCESSING"). Stops at `[DONE]`.
 */
export async function* parseSseStream(
  stream: ReadableStream<Uint8Array>,
  onChunk?: () => void
): AsyncGenerator<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let dataLines: string[] = [];

  const flush = (): string | null => {
    if (dataLines.length === 0) return null;
    const data = dataLines.join("\n");
    dataLines = [];
    return data;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      onChunk?.();
      buffer += decoder.decode(value, { stream: true });

      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        let line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (line.endsWith("\r")) line = line.slice(0, -1);

        if (line === "") {
          const data = flush();
          if (data === null) continue;
          if (data === "[DONE]") return;
          yield data;
        } else if (line.startsWith(":")) {
          continue;
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).replace(/^ /, ""));
        }
        // Other fields (event:, id:, retry:) are not used by OpenRouter.
      }
    }

    buffer += decoder.decode();
    if (buffer.startsWith("data:")) dataLines.push(buffer.slice(5).replace(/^ /, ""));
    const tail = flush();
    if (tail !== null && tail !== "[DONE]") yield tail;
  } finally {
    reader.releaseLock();
  }
}

interface StreamChunk {
  model?: string;
  usage?: OpenRouterUsage;
  error?: unknown;
  choices?: {
    delta?: {
      content?: string | null;
      tool_calls?: {
        index?: number;
        id?: string;
        type?: string;
        function?: { name?: string; arguments?: string };
      }[];
    };
    finish_reason?: string | null;
  }[];
}

/**
 * Reassembles streamed deltas. Tool calls arrive fragmented: the first
 * fragment for an `index` carries `id` + `function.name`, later fragments
 * append to `function.arguments`.
 */
export class OpenRouterStreamAccumulator {
  private content = "";
  private readonly calls = new Map<number, OpenRouterToolCall>();
  private readonly started = new Set<number>();
  private finishReason: string | null = null;
  private model: string | null = null;
  private usage: OpenRouterUsage | null = null;

  /** Apply one parsed chunk; returns events newly produced by it. */
  push(chunk: StreamChunk): UnifyStreamEvent[] {
    const events: UnifyStreamEvent[] = [];
    if (chunk.model) this.model = chunk.model;
    if (chunk.usage) this.usage = chunk.usage;

    for (const choice of chunk.choices ?? []) {
      const delta = choice.delta;
      if (delta?.content) {
        this.content += delta.content;
        events.push({ type: "text_delta", text: delta.content });
      }

      for (const part of delta?.tool_calls ?? []) {
        const index = part.index ?? 0;
        let call = this.calls.get(index);
        if (!call) {
          call = { id: "", type: "function", function: { name: "", arguments: "" } };
          this.calls.set(index, call);
        }
        if (part.id) call.id = part.id;
        // Name arrives once (first fragment); never concatenate repeats.
        if (part.function?.name && !call.function.name) {
          call.function.name = part.function.name;
        }
        if (part.function?.arguments) call.function.arguments += part.function.arguments;

        if (!this.started.has(index) && call.function.name) {
          this.started.add(index);
          events.push({
            type: "tool_call_started",
            index,
            id: call.id || `call_${index}`,
            name: call.function.name,
          });
        }
      }

      if (choice.finish_reason) this.finishReason = choice.finish_reason;
    }

    return events;
  }

  result(): ChatCompletionResult {
    const toolCalls = [...this.calls.entries()]
      .sort(([a], [b]) => a - b)
      .filter(([, call]) => call.function.name)
      .map(([index, call]) => ({
        ...call,
        id: call.id || `call_${index}`,
        function: { ...call.function },
      }));

    return {
      content: this.content,
      toolCalls,
      finishReason: this.finishReason,
      model: this.model,
      usage: this.usage,
    };
  }
}

/**
 * Stream a chat completion. Yields text deltas as they arrive, a marker when
 * each tool call starts, and finally `done` with the fully reassembled result.
 */
export async function* streamChatCompletion(
  options: ChatCompletionOptions
): AsyncGenerator<UnifyStreamEvent> {
  const { apiKey, model } = await getOpenRouterConfig();
  const timeoutMs = options.timeoutMs ?? OPENROUTER_TIMEOUT_MS;
  const deadline = createDeadline(timeoutMs, options.signal);

  try {
    const response = await send(
      buildOpenRouterRequestBody(options, model, true),
      apiKey,
      deadline,
      timeoutMs
    );
    if (!response.body) {
      throw new UnifyProviderError("invalid_response", "OpenRouter returned no stream.", 502);
    }

    const acc = new OpenRouterStreamAccumulator();

    try {
      for await (const data of parseSseStream(response.body, deadline.bump)) {
        let chunk: StreamChunk;
        try {
          chunk = JSON.parse(data) as StreamChunk;
        } catch {
          continue; // tolerate a malformed keep-alive rather than kill the turn
        }
        if (chunk.error) throw mapInlineError(chunk.error, apiKey);
        for (const event of acc.push(chunk)) yield event;
      }
    } catch (error) {
      if (error instanceof UnifyProviderError) throw error;
      if (deadline.signal.aborted) throw abortError(deadline, timeoutMs);
      throw new UnifyProviderError(
        "network",
        "The OpenRouter stream was interrupted.",
        0,
        true
      );
    }

    yield { type: "done", result: acc.result() };
  } finally {
    deadline.clear();
  }
}
