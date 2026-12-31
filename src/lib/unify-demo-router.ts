import type {
  DemoAgentRun,
  DemoApprovalItem,
  DemoDraftAttachment,
} from "@/types";

export const SAMPLE_ATTACHMENT_NAME = "Product Launch Brief.md";

export const INITIAL_DEMO_APPROVALS: DemoApprovalItem[] = [
  {
    id: "seed-approval-reddit",
    title: "r/SaaS launch breakdown post",
    platform: "reddit",
    channelLabel: "r/SaaS",
    targetHandle: "u/founder_dev",
    agentName: "Launch agent",
    scheduledFor: "Today · 4:30 PM",
    body: "We stopped gluing 5 marketing tools together and moved Reddit seeding, X threads, and co-founder approvals into one chat workspace. Happy to share the exact guardrail checklist we use before any AI draft posts.",
    status: "pending",
    checkpoints: {
      brandIdentity: true,
      communicationStyle: true,
      marketingObjective: false,
    },
  },
  {
    id: "seed-approval-x",
    title: "X 6-part founder launch thread",
    platform: "x",
    channelLabel: "X Thread",
    targetHandle: "@buildinpublic",
    agentName: "Growth agent",
    scheduledFor: "Tomorrow · 9:00 AM",
    body: "1/ Most startup marketing breaks between draft and publish. One person writes in Docs, another tweaks in Slack, and nobody remembers what went live.\n\n2/ We built Unify so founders can brief an agent, review every draft at a checkpoint, and ship across channels from one thread.",
    status: "pending",
    checkpoints: {
      brandIdentity: true,
      communicationStyle: true,
      marketingObjective: true,
    },
  },
];

export const INITIAL_DEMO_RUNS: DemoAgentRun[] = [
  {
    id: "run-reddit-seeding",
    name: "Reddit seeding",
    platform: "Reddit",
    agent: "growth",
    status: "Running",
    detail: "4 subreddits · u/founder_dev + Sarah",
  },
  {
    id: "run-x-launch-thread",
    name: "X launch thread",
    platform: "X",
    agent: "launch",
    status: "Scheduled",
    detail: "Tomorrow 9:00 AM · 6 posts on @buildinpublic",
  },
  {
    id: "run-engagement-replies",
    name: "Engagement replies",
    platform: "X",
    agent: "engage",
    status: "Draft",
    detail: "Awaiting human approval checkpoint",
  },
];

export type DemoAgentRouteResult = {
  traceSteps: [string, string, string];
  content: string;
  draft: DemoDraftAttachment;
};

function makeDraftId(slug: string): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `draft-${slug}-${rand}`;
}

export function routeDemoAgentPrompt(
  prompt: string,
  attachmentLabel?: string | null
): DemoAgentRouteResult {
  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();
  const hasBrief = Boolean(attachmentLabel);
  const topicSnippet =
    trimmed.length > 64 ? `${trimmed.slice(0, 61)}...` : trimmed;

  // 0. Reddit research & founder pain-point discovery
  if (
    lower.includes("pain point") ||
    lower.includes("research") ||
    lower.includes("subreddit")
  ) {
    const body =
      `Research brief: "${topicSnippet}"\n\n` +
      `Top recurring founder pain points spotted across r/SaaS, r/startups, and r/Entrepreneur:\n` +
      `1. Context fragmentation — launch copy lives in docs while approvals stall in Slack.\n` +
      `2. Fear of sounding spammy — founders hesitate to automate Reddit replies without a human checkpoint.\n` +
      `3. Inconsistent cadence — strong launch-week energy drops to zero after day 3.\n\n` +
      `Suggested opening comment:\n` +
      `"We ran into this exact handoff bottleneck during our last release — happy to share the pre-publish checklist we use to keep community posts grounded and non-promotional."`;

    return {
      traceSteps: [
        hasBrief
          ? `01 Cross-referencing ${attachmentLabel} with r/SaaS discussions`
          : "01 Scanning r/SaaS, r/startups & r/Entrepreneur pain points",
        "02 Clustering high-intent threads & community tone rules",
        "03 Holding research brief & starter reply at checkpoint",
      ],
      content:
        `**Reddit Pain-Point Research Brief**${hasBrief ? ` (grounded in ${attachmentLabel})` : ""}\n\n` +
        `${body}\n\n` +
        `**Next step:** Review the starter reply in Approvals before queueing engagement on \`u/founder_dev\`.`,
      draft: {
        id: makeDraftId("reddit-research"),
        title: "Reddit pain-point research & reply",
        platform: "reddit",
        channelLabel: "r/SaaS · Research",
        targetHandle: "u/founder_dev",
        agentName: "Growth agent",
        scheduledFor: "Ready on approval",
        body,
      },
    };
  }

  // 1. Reddit launch post / announcement
  if (
    lower.includes("reddit") ||
    lower.includes("r/") ||
    lower.includes("launch") ||
    lower.includes("announcement") ||
    lower.includes("seeding")
  ) {
    const isCustomLaunch =
      !lower.includes("unify") &&
      (lower.includes("dev tool") ||
        lower.includes("for my") ||
        lower.includes("for our") ||
        trimmed.length > 38);

    const body = isCustomLaunch
      ? `Title: Lessons from building for founders — "${topicSnippet}"\n\n` +
        `We kept running into the same friction before launch: too many half-finished drafts, zero clarity on what resonates in r/SaaS, and hesitation around posting anything that feels promotional.\n\n` +
        `Here is the practical breakdown behind "${topicSnippet}" — what problem pushed us to build it, the trade-offs we made in v1, and what broke first with early users.\n\n` +
        `Would love honest feedback from folks here: what part of this workflow still feels hardest on your team?`
      : "Title: We replaced 5 scattered marketing tabs with one chat workspace + approval checkpoints\n\n" +
        "Early-stage marketing usually breaks in the handoff: someone drafts in Notion, pastes into Slack, and loses track of what actually shipped.\n\n" +
        "We built Unify so our team can brief AI agents in chat, check every Reddit/X draft against brand guardrails, and queue posts across co-founder accounts.\n\n" +
        "Curious how other small teams handle review before posting to r/SaaS — manual sign-off or full autopilot?";

    return {
      traceSteps: [
        hasBrief
          ? `01 Reading ${attachmentLabel} & r/SaaS tone rules`
          : "01 Reading r/SaaS & r/Entrepreneur tone rules",
        "02 Drafting practical, zero-hype launch post",
        "03 Holding draft at pre-publish checkpoint",
      ],
      content:
        `**r/SaaS Launch Draft**${hasBrief ? ` (grounded in ${attachmentLabel})` : ""}\n\n` +
        `**Hook:** Lead with the operational pain rather than feature slogans.\n\n` +
        `${body}\n\n` +
        `**Guardrail status:** Held at approval checkpoint before queueing to \`u/founder_dev\`.`,
      draft: {
        id: makeDraftId("reddit-launch"),
        title: isCustomLaunch ? `Launch post: ${topicSnippet.slice(0, 32)}` : "r/SaaS launch announcement",
        platform: "reddit",
        channelLabel: "r/SaaS",
        targetHandle: "u/founder_dev",
        agentName: "Launch agent",
        scheduledFor: "Today · 6:00 PM",
        body,
      },
    };
  }

  // 2. 6-part X founder story / thread
  if (
    lower.includes("thread") ||
    lower.includes("6-part") ||
    lower.includes("story") ||
    lower.includes("changelog") ||
    /\bx\b/.test(lower) ||
    lower.includes("twitter")
  ) {
    const isChangelog = lower.includes("changelog");
    const body = isChangelog
      ? `1/ Shipping update — we turned this week's changelog into a focused release built around "${topicSnippet}".\n\n` +
        `2/ What changed: faster onboarding, tighter defaults, and fewer clicks between idea and live output.\n\n` +
        `3/ Why it mattered: early founders told us speed beats extra settings panels every single time.\n\n` +
        `4/ Under the hood: we stripped redundant steps so teams can review and approve in seconds.\n\n` +
        `5/ Every update still pauses at a brand checkpoint before anything posts publicly.\n\n` +
        `6/ Full notes are live today — reply with what you want us to ship next.`
      : "1/ Founders don't lack ideas. They lose momentum between drafting, team review, and actually hitting publish.\n\n" +
        "2/ Last month our launch copy lived across 4 docs, 2 DMs, and a spreadsheet nobody opened.\n\n" +
        "3/ So we flipped the workflow: chat is the command surface. One brief turns into platform-native drafts.\n\n" +
        "4/ Nothing publishes blind. Every draft stops at a 3-point brand checkpoint.\n\n" +
        "5/ Once approved, co-founder accounts stay coordinated without stepping on each other.\n\n" +
        "6/ We're opening the Unify preview to early founders this week — reply if you want access.";

    return {
      traceSteps: [
        hasBrief
          ? `01 Extracting narrative beats from ${attachmentLabel}`
          : isChangelog
            ? "01 Parsing changelog highlights & X hook constraints"
            : "01 Reading founder voice & X hook constraints",
        "02 Structuring 6-part thread with tight pacing",
        "03 Holding thread at pre-publish checkpoint",
      ],
      content:
        `**6-Part X Founder Thread**${hasBrief ? ` (from ${attachmentLabel})` : ""}\n\n` +
        `${body}\n\n` +
        `**Schedule window:** Staged for \`@buildinpublic\` tomorrow at 9:00 AM once approved.`,
      draft: {
        id: makeDraftId("x-thread"),
        title: isChangelog ? "6-part X changelog thread" : "6-part X founder story thread",
        platform: "x",
        channelLabel: "X Thread",
        targetHandle: "@buildinpublic",
        agentName: "Growth agent",
        scheduledFor: "Tomorrow · 9:00 AM",
        body,
      },
    };
  }

  // 3. Buyer objections / engagement replies
  if (
    lower.includes("objection") ||
    lower.includes("repl") ||
    lower.includes("comment") ||
    lower.includes("different") ||
    lower.includes("scheduling") ||
    lower.includes("pricing")
  ) {
    const body =
      "Objection: \"How is this different from a normal social scheduler?\"\n" +
      "Reply: Schedulers start after the work is done. Unify starts at research and drafting — turning one brief into Reddit/X copy, routing it through your team's approval checkpoint, and then queuing across connected accounts.\n\n" +
      "Objection: \"Will AI spam my founder handle?\"\n" +
      "Reply: Never. Every draft pauses at a human checkpoint until you check tone, positioning, and timing.";

    return {
      traceSteps: [
        hasBrief
          ? `01 Cross-checking objections against ${attachmentLabel}`
          : "01 Reading positioning notes & objection playbook",
        "02 Drafting concise, human reply templates",
        "03 Holding replies at pre-publish checkpoint",
      ],
      content:
        `**Buyer Objection Reply Pack**\n\n` +
        `${body}\n\n` +
        `**Next step:** Review tone checkpoints in Approvals before enabling reply queueing.`,
      draft: {
        id: makeDraftId("objection-replies"),
        title: "Buyer objection reply set",
        platform: "x",
        channelLabel: "X Replies",
        targetHandle: "@buildinpublic",
        agentName: "Engage agent",
        scheduledFor: "Ready on approval",
        body,
      },
    };
  }

  // 4. Product notes / custom founder prompt
  const body =
    `Campaign Angle (${hasBrief ? attachmentLabel : "Founder Brief"}):\n` +
    `Focus: "${topicSnippet}"\n\n` +
    `Primary post:\n` +
    `Most founders treat distribution as an afterthought until launch week. Here is the exact playbook we built around "${topicSnippet}" — clear audience problem first, concrete proof second, and one specific question to invite replies.\n\n` +
    `Distribution plan: 1 Reddit discussion post + 1 follow-up X summary after approval.`;

  return {
    traceSteps: [
      hasBrief
        ? `01 Reading ${attachmentLabel} & workspace brand rules`
        : "01 Parsing founder prompt & channel tone rules",
      "02 Drafting platform-native campaign copy",
      "03 Holding draft at pre-publish checkpoint",
    ],
    content:
      `**Campaign Copy Draft**${hasBrief ? ` · attached ${attachmentLabel}` : ""}\n\n` +
      `${body}\n\n` +
      `**Checkpoint:** Staged for review before queueing to \`@buildinpublic\`.`,
    draft: {
      id: makeDraftId("campaign-copy"),
      title: hasBrief ? "Launch brief campaign copy" : "Custom campaign draft",
      platform: "x",
      channelLabel: "X + Reddit",
      targetHandle: "@buildinpublic",
      agentName: "Growth agent",
      scheduledFor: "Next optimal slot",
      body,
    },
  };
}
