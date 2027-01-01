import { z } from "zod";

import { ALL_UNIFY_TOOLS } from "./tools";
import type {
  AnyUnifyTool,
  UnifyActionSummary,
  UnifyContext,
  UnifyToolResult,
} from "./types";

/**
 * Central Unify tool registry + policy gatekeeper.
 *
 * Pure module (no server-only imports) so it is unit-testable; the actual
 * tool implementations that touch databases live in their own server files.
 */

const TOOL_NAME_RE = /^[a-zA-Z0-9_-]{1,64}$/;

/** OpenAI / OpenRouter function-tool definition. */
export interface OpenRouterToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

/**
 * Zod 4 schema -> JSON Schema for the `tools[].function.parameters` field.
 *
 * Uses `io: "input"` because the model produces the *input* side (defaults are
 * optional for it), and `unrepresentable: "any"` so a stray transform never
 * crashes tool listing. The `$schema` marker is stripped - providers reject or
 * ignore it.
 */
export function zodToToolParameters(
  schema: z.ZodTypeAny
): Record<string, unknown> {
  const json = z.toJSONSchema(schema, {
    target: "draft-7",
    io: "input",
    unrepresentable: "any",
  }) as Record<string, unknown>;

  delete json.$schema;

  if (json.type !== "object") {
    throw new Error(
      "Unify tool inputSchema must be a z.object(...) - function parameters are always an object."
    );
  }
  if (!json.properties) json.properties = {};

  return json;
}

export function toOpenRouterTool(tool: AnyUnifyTool): OpenRouterToolDefinition {
  return {
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: zodToToolParameters(tool.inputSchema),
    },
  };
}

// --- Policy gatekeeper -------------------------------------------------------

export type PolicyDecision =
  | { kind: "execute"; tool: AnyUnifyTool; input: unknown }
  | {
      kind: "require_approval";
      tool: AnyUnifyTool;
      input: unknown;
      summary: UnifyActionSummary;
    }
  | { kind: "deny"; result: Extract<UnifyToolResult, { ok: false }> };

function parseArgs(raw: unknown): { ok: true; value: unknown } | { ok: false } {
  if (raw === undefined || raw === null || raw === "") return { ok: true, value: {} };
  if (typeof raw !== "string") return { ok: true, value: raw };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}

function defaultSummary(tool: AnyUnifyTool, input: unknown): UnifyActionSummary {
  return {
    summary: `Run ${tool.name}`,
    preview:
      input && typeof input === "object" ? (input as Record<string, unknown>) : { input },
  };
}

export interface UnifyToolRegistry {
  list(): AnyUnifyTool[];
  get(name: string): AnyUnifyTool | undefined;
  /** Tools to advertise to the model. Postgres-only tools are hidden when it is down. */
  toOpenRouterTools(ctx?: Pick<UnifyContext, "postgresReady">): OpenRouterToolDefinition[];
  /** Validate and classify a model-proposed tool call. Never executes. */
  evaluate(
    name: string,
    rawArgs: unknown,
    ctx: Pick<UnifyContext, "postgresReady">
  ): PolicyDecision;
  /**
   * Gate + run. Read tools execute; write tools return the approval decision
   * untouched so the caller can persist a UnifyPendingAction.
   */
  dispatch(
    name: string,
    rawArgs: unknown,
    ctx: UnifyContext
  ): Promise<
    | { kind: "executed"; result: UnifyToolResult }
    | Extract<PolicyDecision, { kind: "require_approval" }>
    | { kind: "denied"; result: UnifyToolResult }
  >;
  /** Run a write tool AFTER the founder approved it. Re-validates input. */
  executeApproved(
    name: string,
    rawArgs: unknown,
    ctx: UnifyContext
  ): Promise<UnifyToolResult>;
}

async function runSafely(
  tool: AnyUnifyTool,
  ctx: UnifyContext,
  input: unknown
): Promise<UnifyToolResult> {
  try {
    return await tool.execute(ctx, input);
  } catch (error) {
    // Do not forward raw error text to the model: it can contain tokens or
    // internal details. Log server-side, return a generic envelope.
    console.error(`[unify] tool ${tool.name} failed`, error);
    return {
      ok: false,
      code: "execution_failed",
      message: `The ${tool.name} tool failed to run.`,
    };
  }
}

export function createToolRegistry(tools: AnyUnifyTool[]): UnifyToolRegistry {
  const byName = new Map<string, AnyUnifyTool>();

  for (const tool of tools) {
    if (!TOOL_NAME_RE.test(tool.name)) {
      throw new Error(`Invalid Unify tool name: ${tool.name}`);
    }
    if (byName.has(tool.name)) {
      throw new Error(`Duplicate Unify tool name: ${tool.name}`);
    }
    // Fail at startup, not mid-conversation, if a schema is not an object.
    zodToToolParameters(tool.inputSchema);
    byName.set(tool.name, tool);
  }

  const evaluate: UnifyToolRegistry["evaluate"] = (name, rawArgs, ctx) => {
    const tool = byName.get(name);
    if (!tool) {
      return {
        kind: "deny",
        result: { ok: false, code: "unknown_tool", message: `Unknown tool: ${name}` },
      };
    }

    if (tool.requiresPostgres && !ctx.postgresReady) {
      return {
        kind: "deny",
        result: {
          ok: false,
          code: "DB_UNCONFIGURED",
          message: `${tool.name} needs PostgreSQL storage, which is not configured.`,
          actionUrl: "/dashboard/settings",
        },
      };
    }

    const parsed = parseArgs(rawArgs);
    if (!parsed.ok) {
      return {
        kind: "deny",
        result: {
          ok: false,
          code: "invalid_input",
          message: "Tool arguments were not valid JSON.",
        },
      };
    }

    const validated = tool.inputSchema.safeParse(parsed.value);
    if (!validated.success) {
      return {
        kind: "deny",
        result: {
          ok: false,
          code: "invalid_input",
          message: `Invalid arguments for ${tool.name}: ${formatZodIssues(validated.error)}`,
        },
      };
    }

    if (tool.riskTier === "read" || tool.riskTier === "draft_write") {
      return { kind: "execute", tool, input: validated.data };
    }

    return {
      kind: "require_approval",
      tool,
      input: validated.data,
      summary: tool.summarizeAction
        ? tool.summarizeAction(validated.data)
        : defaultSummary(tool, validated.data),
    };
  };

  return {
    list: () => [...byName.values()],
    get: (name) => byName.get(name),

    toOpenRouterTools(ctx) {
      return [...byName.values()]
        .filter((tool) => !(tool.requiresPostgres && ctx && !ctx.postgresReady))
        .map(toOpenRouterTool);
    },

    evaluate,

    async dispatch(name, rawArgs, ctx) {
      const decision = evaluate(name, rawArgs, ctx);
      if (decision.kind === "deny") return { kind: "denied", result: decision.result };
      if (decision.kind === "require_approval") return decision;
      return {
        kind: "executed",
        result: await runSafely(decision.tool, ctx, decision.input),
      };
    },

    async executeApproved(name, rawArgs, ctx) {
      const decision = evaluate(name, rawArgs, ctx);
      if (decision.kind === "deny") return decision.result;
      return runSafely(decision.tool, ctx, decision.input);
    },
  };
}

/**
 * The application registry containing all registered Unify tools (Tiers 1, 2, 3).
 */
export const UNIFY_TOOLS: AnyUnifyTool[] = [...ALL_UNIFY_TOOLS];

export const unifyToolRegistry = createToolRegistry(UNIFY_TOOLS);
