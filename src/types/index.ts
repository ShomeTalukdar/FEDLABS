export type NavLink = {
  label: string;
  href: string;
};

export type SocialLink = {
  label: string;
  href: string;
};

export type Pillar = {
  title: string;
  highlight: string;
  description: string;
};

export type ProductStatus = "live" | "preview" | "coming-soon";

export type ProductIconKey = "agents" | "terminal" | "chart" | "events";

export type Product = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  status: ProductStatus;
  icon: ProductIconKey;
  highlights: string[];
  href?: string;
  featured?: boolean;
};

export type FeatureIconKey =
  | "connect"
  | "team"
  | "agent"
  | "reddit"
  | "xLogo"
  | "schedule"
  | "analytics"
  | "approval";

export type Feature = {
  id: string;
  title: string;
  teaser: string;
  icon: FeatureIconKey;
};

export type WorkflowStep = {
  step: number;
  title: string;
  description: string;
};

export type ConnectedAccount = {
  platform: "reddit" | "x" | "linkedin";
  handle: string;
  owner: string;
  status: "connected" | "pending";
};

export type MoatItem = {
  label: string;
};

export type ChatRole = "user" | "assistant";

export type UnifyWorkspaceView =
  | "chat"
  | "approvals"
  | "channels"
  | "accounts"
  | "runs";

export type DemoDraftAttachment = {
  id: string;
  title: string;
  platform: "reddit" | "x" | "linkedin";
  channelLabel: string;
  targetHandle: string;
  agentName: string;
  scheduledFor: string;
  body: string;
};

export type DemoApprovalItem = DemoDraftAttachment & {
  status: "pending" | "approved";
  checkpoints: Record<BrandCheckpointKey, boolean>;
};

export type DemoAgentRun = {
  id: string;
  name: string;
  platform: "Reddit" | "X" | "LinkedIn";
  agent: "growth" | "launch" | "engage";
  status: "Running" | "Scheduled" | "Queued" | "Draft";
  detail: string;
  isNew?: boolean;
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  attachmentLabel?: string;
  traceSteps?: string[];
  draft?: DemoDraftAttachment;
};

export type ChatThread = {
  id: string;
  title: string;
  preview: string;
  messages: ChatMessage[];
};

export type TeamMemberRole = "admin" | "member";

export type TeamMember = {
  id: string;
  name: string;
  role: string;
  access: TeamMemberRole;
  status: "online" | "away";
};

export type ApprovalPlatform = "reddit" | "x" | "linkedin";

export type ApprovalStatus =
  | "pending"
  | "changes_requested"
  | "approved"
  | "rejected";

export type WorkflowMode = "solo" | "team";

export type ApprovalRole = "admin" | "reviewer" | "contributor";

export type BrandCheckpointKey =
  | "brandIdentity"
  | "communicationStyle"
  | "marketingObjective";

export type ApprovalTeamMember = {
  id: string;
  name: string;
  title: string;
  role: ApprovalRole;
  canApprove: boolean;
  canPublish: boolean;
  platforms: ApprovalPlatform[];
};

export type ApprovalDraftItem = {
  id: string;
  title: string;
  platform: ApprovalPlatform;
  targetHandle: string;
  channelLabel: string;
  agentName: string;
  objective: string;
  scheduledFor: string;
  status: ApprovalStatus;
  assignedReviewerId: string;
  content: string;
  checkpoints: Record<BrandCheckpointKey, boolean>;
  reviewerNote?: string;
  updatedAt: string;
};

export type ApprovalAuditAction =
  | "generated"
  | "edited"
  | "approved"
  | "changes_requested"
  | "rejected"
  | "reassigned"
  | "permission_updated"
  | "reopened";

export type ApprovalAuditEntry = {
  id: string;
  draftId: string;
  draftTitle: string;
  actor: string;
  actorRole: string;
  action: ApprovalAuditAction;
  detail: string;
  timestamp: string;
};
