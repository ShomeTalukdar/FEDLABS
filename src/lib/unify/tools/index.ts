import "server-only";

import type { AnyUnifyTool } from "../types";
import {
  TIER2_WRITE_TOOLS,
  TIER3_EXTERNAL_ACTION_TOOLS,
} from "./actions-tools";
import { ANALYTICS_TOOLS } from "./analytics-tools";
import { CONNECTIONS_TOOLS } from "./connections-tools";
import { REDDIT_TOOLS } from "./reddit-tools";
import { WORKSPACE_TOOLS } from "./workspace-tools";
import { YOUTUBE_TOOLS } from "./youtube-tools";

export {
  ACTION_TOOLS,
  addPostCommentTool,
  approveOrRejectPostTool,
  createCalendarEventTool,
  createContentDraftTool,
  createRedditWatchTool,
  inviteTeamMemberTool,
  queueRedditPostTool,
  scheduleWorkspacePostTool,
  TIER2_WRITE_TOOLS,
  TIER3_EXTERNAL_ACTION_TOOLS,
} from "./actions-tools";
export { ANALYTICS_TOOLS, getWorkspaceAnalyticsTool, getYoutubeChannelAnalyticsTool } from "./analytics-tools";
export { CONNECTIONS_TOOLS, getEcosystemStatusTool } from "./connections-tools";
export {
  getRedditOverviewTool,
  listRedditQueueTool,
  listRedditWatchesTool,
  REDDIT_TOOLS,
  searchRedditTrendsTool,
} from "./reddit-tools";
export {
  listCalendarEventsTool,
  listRecentActivityTool,
  listTeamMembersTool,
  listWorkspacePostsTool,
  WORKSPACE_TOOLS,
} from "./workspace-tools";
export { searchYoutubeTrendsTool, YOUTUBE_TOOLS } from "./youtube-tools";

/** All Tier-1 (`riskTier: "read"`) Unify tools. */
export const UNIFY_READ_TOOLS: AnyUnifyTool[] = [
  ...CONNECTIONS_TOOLS,
  ...ANALYTICS_TOOLS,
  ...REDDIT_TOOLS,
  ...YOUTUBE_TOOLS,
  ...WORKSPACE_TOOLS,
];

/** All registered Unify tools across Tiers 1, 2, and 3. */
export const ALL_UNIFY_TOOLS: AnyUnifyTool[] = [
  ...UNIFY_READ_TOOLS,
  ...TIER2_WRITE_TOOLS,
  ...TIER3_EXTERNAL_ACTION_TOOLS,
];

