import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

import {
  createToolRegistry,
  toOpenRouterTool,
  unifyToolRegistry,
  zodToToolParameters,
} from "./registry";
import { defineUnifyTool, type UnifyContext } from "./types";

const ctx: UnifyContext = {
  workspaceId: "ws_1",
  workspaceName: "Test",
  prismaUserId: "u_1",
  userId: "00000000-0000-5000-8000-000000000000",
  postgresReady: true,
};

const readTool = defineUnifyTool({
  name: "youtube_channel_stats",
  description: "Read channel stats.",
  category: "youtube",
  riskTier: "read",
  inputSchema: z.object({
    channelId: z.string().min(1).describe("YouTube channel id"),
    days: z.number().int().min(1).max(90).default(28),
    metric: z.enum(["views", "subscribers"]).optional(),
  }),
  execute: vi.fn(async (_ctx, input) => ({ ok: true as const, data: input })),
});

const writeTool = defineUnifyTool({
  name: "reddit_submit_post",
  description: "Publish a Reddit post.",
  category: "reddit",
  riskTier: "external_action",
  requiresPostgres: true,
  inputSchema: z.object({ subreddit: z.string(), title: z.string() }),
  summarizeAction: (input) => ({
    summary: `Post "${input.title}" to r/${input.subreddit}`,
    preview: { subreddit: input.subreddit, title: input.title },
  }),
  execute: vi.fn(async () => ({ ok: true as const, data: { id: "t3_x" } })),
});

describe("zodToToolParameters", () => {
  it("converts a Zod 4 object to an OpenAI-compatible JSON schema", () => {
    const params = zodToToolParameters(readTool.inputSchema);

    expect(params.$schema).toBeUndefined();
    expect(params.type).toBe("object");
    expect(params.properties).toMatchObject({
      channelId: { type: "string", minLength: 1, description: "YouTube channel id" },
      days: { type: "integer", minimum: 1, maximum: 90, default: 28 },
      metric: { type: "string", enum: ["views", "subscribers"] },
    });
    // Input-side: defaulted and optional fields are not required of the model.
    expect(params.required).toEqual(["channelId"]);
  });

  it("rejects non-object schemas", () => {
    expect(() => zodToToolParameters(z.string())).toThrow(/z\.object/);
  });

  it("emits properties for an empty object", () => {
    expect(zodToToolParameters(z.object({}))).toMatchObject({
      type: "object",
      properties: {},
    });
  });

  it("wraps a tool in the function-tool envelope", () => {
    const def = toOpenRouterTool(readTool);
    expect(def.type).toBe("function");
    expect(def.function.name).toBe("youtube_channel_stats");
    expect(def.function.description).toBe("Read channel stats.");
    expect(def.function.parameters.type).toBe("object");
  });
});

describe("createToolRegistry", () => {
  it("rejects duplicate and invalid tool names", () => {
    expect(() => createToolRegistry([readTool, readTool])).toThrow(/Duplicate/);
    expect(() =>
      createToolRegistry([{ ...readTool, name: "bad name!" }])
    ).toThrow(/Invalid/);
  });

  it("hides Postgres-only tools when Postgres is down", () => {
    const registry = createToolRegistry([readTool, writeTool]);
    expect(registry.toOpenRouterTools({ postgresReady: true })).toHaveLength(2);
    expect(
      registry.toOpenRouterTools({ postgresReady: false }).map((t) => t.function.name)
    ).toEqual(["youtube_channel_stats"]);
  });
});

describe("policy gatekeeper", () => {
  const registry = createToolRegistry([readTool, writeTool]);

  it("executes read tools immediately with parsed + defaulted input", async () => {
    const outcome = await registry.dispatch(
      "youtube_channel_stats",
      JSON.stringify({ channelId: "UC1" }),
      ctx
    );
    expect(outcome).toEqual({
      kind: "executed",
      result: { ok: true, data: { channelId: "UC1", days: 28 } },
    });
  });

  it("requires approval for external actions and never executes them", async () => {
    const outcome = await registry.dispatch(
      "reddit_submit_post",
      { subreddit: "startups", title: "Hello" },
      ctx
    );
    expect(outcome.kind).toBe("require_approval");
    if (outcome.kind !== "require_approval") return;
    expect(outcome.summary.summary).toBe('Post "Hello" to r/startups');
    expect(writeTool.execute).not.toHaveBeenCalled();
  });

  it("denies unknown tools, bad JSON, invalid args, and missing Postgres", () => {
    expect(registry.evaluate("nope", {}, ctx)).toMatchObject({
      kind: "deny",
      result: { code: "unknown_tool" },
    });
    expect(registry.evaluate("youtube_channel_stats", "{oops", ctx)).toMatchObject({
      kind: "deny",
      result: { code: "invalid_input" },
    });
    expect(
      registry.evaluate("youtube_channel_stats", { channelId: "UC1", days: 500 }, ctx)
    ).toMatchObject({ kind: "deny", result: { code: "invalid_input" } });
    expect(
      registry.evaluate("reddit_submit_post", { subreddit: "a", title: "b" }, {
        postgresReady: false,
      })
    ).toMatchObject({ kind: "deny", result: { code: "DB_UNCONFIGURED" } });
  });

  it("executes approved actions after re-validation", async () => {
    const result = await registry.executeApproved(
      "reddit_submit_post",
      { subreddit: "startups", title: "Hello" },
      ctx
    );
    expect(result).toEqual({ ok: true, data: { id: "t3_x" } });
  });

  it("wraps thrown tool errors without leaking their message", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const boom = createToolRegistry([
      defineUnifyTool({
        ...readTool,
        name: "boom",
        execute: async () => {
          throw new Error("token=secret123");
        },
      }),
    ]);
    const outcome = await boom.dispatch("boom", { channelId: "x" }, ctx);
    expect(outcome).toMatchObject({
      kind: "executed",
      result: { ok: false, code: "execution_failed" },
    });
    expect(JSON.stringify(outcome)).not.toContain("secret123");
    errorSpy.mockRestore();
  });

  it("registers all 20 Tier-1/2/3 tools and converts them to OpenRouter schemas", () => {
    const names = unifyToolRegistry.list().map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "get_ecosystem_status",
        "get_workspace_analytics",
        "get_youtube_channel_analytics",
        "search_reddit_trends",
        "get_reddit_overview",
        "list_reddit_watches",
        "list_reddit_queue",
        "search_youtube_trends",
        "list_workspace_posts",
        "list_calendar_events",
        "list_team_members",
        "list_recent_activity",
        "create_content_draft",
        "add_post_comment",
        "create_calendar_event",
        "create_reddit_watch",
        "approve_or_reject_post",
        "schedule_workspace_post",
        "queue_reddit_post",
        "invite_team_member",
      ])
    );
    expect(unifyToolRegistry.toOpenRouterTools({ postgresReady: true })).toHaveLength(20);
    // Without Postgres, the 9 Postgres-backed tools are hidden (11 remain).
    const offlineNames = unifyToolRegistry
      .toOpenRouterTools({ postgresReady: false })
      .map((t) => t.function.name);
    expect(offlineNames).toEqual(
      expect.arrayContaining([
        "get_ecosystem_status",
        "list_workspace_posts",
        "list_calendar_events",
        "list_team_members",
        "list_recent_activity",
        "create_content_draft",
        "add_post_comment",
        "create_calendar_event",
        "approve_or_reject_post",
        "schedule_workspace_post",
        "invite_team_member",
      ])
    );
    expect(offlineNames).toHaveLength(11);
  });
});
