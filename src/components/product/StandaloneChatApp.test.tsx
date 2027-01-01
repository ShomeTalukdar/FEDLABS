import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const searchParamsState = { value: new URLSearchParams() };

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => searchParamsState.value,
  usePathname: () => "/chat",
}));

import { StandaloneChatApp } from "./StandaloneChatApp";

function createSseResponse(events: { event: string; data: unknown }[]): Response {
  const encoder = new TextEncoder();
  const payload = events
    .map((e) => `event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`)
    .join("");
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(payload));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

const fetchMock = vi.fn();

beforeEach(() => {
  searchParamsState.value = new URLSearchParams();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("StandaloneChatApp", () => {
  it("auto-submits ?prompt=, streams SSE trace + inline card + approval card, and confirms with edited overrides", async () => {
    const user = userEvent.setup();
    searchParamsState.value = new URLSearchParams(
      "prompt=Find+onboarding+pain+points+and+queue+a+post"
    );

    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "/api/settings") {
        return new Response(
          JSON.stringify({
            settings: { OPENROUTER_API_KEY: "env", OPENROUTER_MODEL: "unset" },
            values: { OPENROUTER_MODEL: "anthropic/claude-sonnet-5.6" },
            databaseReady: true,
          })
        );
      }
      if (url === "/api/connections") {
        return new Response(
          JSON.stringify({
            databaseReady: true,
            connections: [
              { id: "c1", platform: "reddit", handle: "u/founder", status: "connected" },
            ],
          })
        );
      }
      if (url === "/api/unify/threads") {
        return new Response(JSON.stringify({ threads: [] }));
      }
      if (url === "/api/unify/chat" && init?.method === "POST") {
        return createSseResponse([
          {
            event: "thread",
            data: { threadId: "th_live_1", title: "Find onboarding pain points" },
          },
          { event: "status", data: { phase: "running_tools" } },
          {
            event: "tool_start",
            data: {
              callId: "c_rd",
              toolName: "search_reddit_trends",
              label: "Searching Reddit discussions & pain signals",
            },
          },
          {
            event: "tool_result",
            data: {
              callId: "c_rd",
              toolName: "search_reddit_trends",
              ok: true,
              summary: "Analyzed 14 posts in r/SaaS",
              uiCard: {
                type: "reddit_evidence",
                title: 'Reddit Evidence: "onboarding"',
                subtitle: "14 posts scanned across 1 subreddit",
                data: {
                  painSignals: [{ label: "wishes a tool existed", count: 3 }],
                  topPosts: [
                    {
                      id: "p1",
                      title: "Onboarding drops 60% after signup",
                      subreddit: "SaaS",
                      permalink: "https://www.reddit.com/r/SaaS/comments/p1/onboarding/",
                      score: 142,
                      comments: 31,
                    },
                  ],
                },
              },
            },
          },
          {
            event: "approval_required",
            data: {
              actionId: "act_q_1",
              toolName: "queue_reddit_post",
              summary: 'Queue Reddit post "Onboarding teardown" to r/SaaS',
              preview: {
                subreddit: "SaaS",
                title: "Onboarding teardown",
                body: "Practical lessons from 14 threads.",
                scheduledFor: "2027-01-02T15:00:00.000Z",
              },
              expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
            },
          },
          {
            event: "delta",
            data: {
              text: "Found strong onboarding friction in **r/SaaS**. Review and confirm the queued post below.",
            },
          },
          {
            event: "done",
            data: { messageId: "msg_final_1", model: "anthropic/claude-sonnet-5.6" },
          },
        ]);
      }
      if (url === "/api/unify/actions/act_q_1/confirm" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            ok: true,
            status: "EXECUTED",
            actionId: "act_q_1",
            result: {
              ok: true,
              data: { queueId: "rq_1" },
              deepLink: { label: "View Reddit Queue", href: "/dashboard/trends" },
            },
          })
        );
      }
      return new Response("{}", { status: 404 });
    });

    render(<StandaloneChatApp />);

    // Streamed text + Reddit evidence card + Approval gate card appear
    expect(
      await screen.findByText(/Onboarding drops 60% after signup/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Confirm Reddit Queue/i)).toBeInTheDocument();
    // Unified shell mode tabs + live connected count badge in rail footer
    expect(screen.getByRole("tab", { name: /^Chat$/i })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByRole("tab", { name: /^Workspace$/i })).toHaveAttribute(
      "aria-selected",
      "false"
    );
    expect(
      screen.getByRole("link", { name: /Connections/i })
    ).toHaveTextContent("1");

    // Expand quiet Execution Trace Pill
    const traceBtn = screen.getByRole("button", { name: /Analyzed 14 posts in r\/SaaS/i });
    await user.click(traceBtn);
    expect(screen.getByText("search_reddit_trends")).toBeInTheDocument();

    // Edit inline title field and click Confirm Action
    const titleInput = screen.getByDisplayValue("Onboarding teardown");
    await user.clear(titleInput);
    await user.type(titleInput, "Updated Onboarding Teardown");
    await user.click(screen.getByRole("button", { name: /Confirm Action/i }));

    // Morphs into verified emerald receipt
    expect(await screen.findByText(/Confirmed & Executed/i)).toBeInTheDocument();

    const confirmCall = fetchMock.mock.calls.find(
      ([u]) => u === "/api/unify/actions/act_q_1/confirm"
    );
    expect(confirmCall).toBeDefined();
    expect(JSON.parse(confirmCall![1].body as string)).toEqual({
      overrides: { title: "Updated Onboarding Teardown" },
    });
  });

  it("restores persisted thread, uiCards, and executed approval state on reload (?thread=)", async () => {
    searchParamsState.value = new URLSearchParams("thread=th_saved");

    fetchMock.mockImplementation(async (url: string) => {
      if (url === "/api/settings") {
        return new Response(
          JSON.stringify({
            settings: { OPENROUTER_API_KEY: "env" },
            values: {},
            databaseReady: true,
          })
        );
      }
      if (url === "/api/connections") {
        return new Response(JSON.stringify({ databaseReady: true, connections: [] }));
      }
      if (url === "/api/unify/threads") {
        return new Response(
          JSON.stringify({
            threads: [
              {
                id: "th_saved",
                title: "Analytics Briefing",
                model: "anthropic/claude-sonnet-5.6",
                createdAt: "2026-12-31T10:00:00.000Z",
                updatedAt: "2026-12-31T11:00:00.000Z",
                lastMessagePreview: "YouTube is at 4,200 subscribers.",
                lastMessageRole: "assistant",
                messageCount: 2,
                pendingActionCount: 1,
              },
            ],
          })
        );
      }
      if (url === "/api/unify/threads/th_saved") {
        return new Response(
          JSON.stringify({
            thread: { id: "th_saved", title: "Analytics Briefing" },
            messages: [
              {
                id: "m1",
                role: "user",
                content: "Check analytics",
                model: null,
                toolCalls: null,
                uiCards: [],
                toolTraces: [],
                createdAt: "2026-12-31T10:00:00.000Z",
              },
              {
                id: "m2",
                role: "assistant",
                content: "YouTube is at 4,200 subscribers.",
                model: "anthropic/claude-sonnet-5.6",
                toolCalls: null,
                uiCards: [
                  {
                    type: "analytics_snapshot",
                    title: "Workspace Analytics Snapshot",
                    subtitle: "1 of 1 connected account reporting live numbers",
                    data: {
                      accounts: [
                        {
                          connectionId: "c_yt",
                          platform: "youtube",
                          handle: "@fedlabs",
                          state: "ok",
                          metrics: [
                            { key: "subscribers", label: "Subscribers", value: 4200, kind: "count" },
                          ],
                        },
                      ],
                    },
                  },
                ],
                toolTraces: [
                  {
                    id: "t1",
                    toolCallId: "tc1",
                    toolName: "get_workspace_analytics",
                    ok: true,
                    summary: "1 of 1 connected account reporting",
                    createdAt: "2026-12-31T10:00:01.000Z",
                  },
                ],
                createdAt: "2026-12-31T10:00:02.000Z",
              },
            ],
            pendingActions: [
              {
                id: "pa_done",
                threadId: "th_saved",
                toolName: "approve_or_reject_post",
                summary: 'Approve post "Launch Thread"',
                args: {},
                preview: {},
                status: "EXECUTED",
                result: { deepLink: { label: "Open Post", href: "/dashboard/ws_1/content/p1" } },
                error: null,
                expiresAt: "2026-12-31T12:00:00.000Z",
                resolvedAt: "2026-12-31T10:05:00.000Z",
              },
            ],
          })
        );
      }
      return new Response("{}", { status: 404 });
    });

    render(<StandaloneChatApp />);

    expect(
      await screen.findByText(/Workspace Analytics Snapshot/i)
    ).toBeInTheDocument();
    expect(screen.getByText("4,200")).toBeInTheDocument();
    expect(screen.getByText(/Confirmed & Executed/i)).toBeInTheDocument();
  });

  it("shows graceful OpenRouter setup card without exposing developer SQLite badges", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === "/api/settings") {
        return new Response(
          JSON.stringify({
            settings: { OPENROUTER_API_KEY: "unset", OPENROUTER_MODEL: "unset" },
            values: { OPENROUTER_MODEL: "anthropic/claude-sonnet-5.6" },
            databaseReady: false,
          })
        );
      }
      if (url === "/api/connections") {
        return new Response(
          JSON.stringify({ databaseReady: false, connections: [] })
        );
      }
      if (url === "/api/unify/threads") {
        return new Response(JSON.stringify({ threads: [] }));
      }
      if (url === "/api/user/workspaces") {
        return new Response(JSON.stringify({ workspaces: [{ id: "ws_1", name: "FED Labs" }] }));
      }
      return new Response("{}", { status: 404 });
    });

    render(<StandaloneChatApp />);

    await waitFor(() => {
      expect(
        screen.getByText(/OpenRouter API key not connected/i)
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/SQLite mode/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/TRY ASKING/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Configure in Settings/i })
    ).toHaveAttribute("href", "/dashboard/settings");
    expect(
      screen.getByRole("button", { name: /Platform briefing/i })
    ).toBeInTheDocument();
  });
});
