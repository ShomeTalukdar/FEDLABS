"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AvatarComponent } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  X,
  Trash2,
  MoreHorizontal,
  Loader2,
  Shield,
  Key,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Check,
  AlertCircle,
  CheckCircle2,
  Save,
} from "lucide-react";
import {
  InstagramLogo as Instagram,
  FacebookLogo as Facebook,
  LinkedinLogo as Linkedin,
} from "@phosphor-icons/react";
import { cn, getStatusColor } from "@/lib/utils";
import { UnifySettingsTabs } from "@/components/unify-shell/UnifySettingsTabs";
import { useToast } from "@/hooks/use-toast";

const ROLE_OPTIONS = [
  { value: "ADMIN", label: "Admin" },
  { value: "MARKETING_MANAGER", label: "Marketing Manager" },
  { value: "CONTENT_CREATOR", label: "Content Creator" },
  { value: "REVIEWER", label: "Reviewer" },
] as const;

const PLATFORM_OPTIONS = [
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "FACEBOOK", label: "Facebook" },
  { value: "LINKEDIN", label: "LinkedIn" },
  { value: "X", label: "X (Twitter)" },
] as const;

const PLATFORM_BADGE_STYLES: Record<string, string> = {
  INSTAGRAM: "bg-pink-500/20 text-pink-300",
  FACEBOOK: "bg-blue-500/20 text-blue-300",
  LINKEDIN: "bg-sky-500/20 text-sky-300",
  X: "bg-white/15 text-white",
};

interface AccountPermissionItem {
  id: string;
  userId: string;
  canRead: boolean;
  canWrite: boolean;
  canPublish: boolean;
  canManage: boolean;
  user: { id: string; name: string | null; email: string; image: string | null };
}

interface SocialAccount {
  id: string;
  platform: string;
  platformAccountId: string;
  accountName: string;
  accountUsername: string | null;
  tokenExpiresAt: string | null;
  scope: string | null;
  status: string;
  ownerId: string;
  owner: { id: string; name: string | null; email: string; image: string | null };
  permissions: AccountPermissionItem[];
}

interface Member {
  id: string;
  userId: string;
  role: string;
  permissions: Record<string, unknown>;
  joinedAt: string;
  user: { id: string; name: string | null; email: string; image: string | null };
}

interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  ownerId: string;
}

interface SettingsContentProps {
  socialAccounts: SocialAccount[];
  members: Member[];
  workspace: Workspace;
  currentUserId: string;
  workspaceId: string;
  canManageMembers: boolean;
  canManageSettings: boolean;
  canManageSocialAccounts: boolean;
  initialTab?: "general" | "accounts" | "members";
  oauthSuccess?: string | null;
  oauthError?: string | null;
}

const EMPTY_MANUAL_FORM = {
  platform: "INSTAGRAM",
  platformAccountId: "",
  accountName: "",
  accountUsername: "",
  accessToken: "",
  refreshToken: "",
};

function getPlatformIconComponent(platform: string) {
  switch (platform) {
    case "INSTAGRAM":
      return <Instagram className="h-6 w-6" />;
    case "FACEBOOK":
      return <Facebook className="h-6 w-6" />;
    case "LINKEDIN":
      return <Linkedin className="h-6 w-6" />;
    case "X":
      return <X className="h-6 w-6" />;
    default:
      return <Key className="h-6 w-6" />;
  }
}

export function SettingsContent({
  socialAccounts: initialAccounts,
  members: initialMembers,
  workspace,
  currentUserId,
  workspaceId,
  canManageMembers,
  canManageSettings,
  canManageSocialAccounts,
  initialTab = "general",
  oauthSuccess = null,
  oauthError = null,
}: SettingsContentProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [accounts, setAccounts] = useState<SocialAccount[]>(initialAccounts);
  const [members, setMembers] = useState<Member[]>(initialMembers);

  // OAuth callback feedback banner
  const [oauthBanner, setOauthBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(
    oauthSuccess
      ? { tone: "ok", text: oauthSuccess }
      : oauthError
        ? { tone: "error", text: oauthError }
        : null
  );

  // General workspace form state
  const [workspaceName, setWorkspaceName] = useState(workspace.name);
  const [workspaceDescription, setWorkspaceDescription] = useState(
    workspace.description || ""
  );
  const [savingWorkspace, setSavingWorkspace] = useState(false);

  // Delete workspace confirmation dialog
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingWorkspace, setDeletingWorkspace] = useState(false);

  // Connect social account dialog state
  const [connectDialogOpen, setConnectDialogOpen] = useState(false);
  const [oauthPlatform, setOauthPlatform] = useState<string>("INSTAGRAM");
  const [redirectingOAuth, setRedirectingOAuth] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [connectingManual, setConnectingManual] = useState(false);
  const [connectForm, setConnectForm] = useState(EMPTY_MANUAL_FORM);

  // Disconnect account dialog & permission busy state
  const [accountToDisconnect, setAccountToDisconnect] = useState<SocialAccount | null>(null);
  const [disconnectingAccount, setDisconnectingAccount] = useState(false);
  const [updatingPermKey, setUpdatingPermKey] = useState<string | null>(null);

  // Member role / removal state
  const [updatingRoleUserId, setUpdatingRoleUserId] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<Member | null>(null);
  const [removingMember, setRemovingMember] = useState(false);

  const isOwner = workspace.ownerId === currentUserId;

  useEffect(() => {
    if (oauthSuccess) {
      toast({ title: "Account connected", description: oauthSuccess });
    } else if (oauthError) {
      toast({
        title: "OAuth connection failed",
        description: oauthError,
        variant: "destructive",
      });
    }
  }, [oauthSuccess, oauthError, toast]);

  const handleSaveWorkspace = async () => {
    const trimmedName = workspaceName.trim();
    if (!trimmedName) {
      toast({
        title: "Validation error",
        description: "Workspace name cannot be empty.",
        variant: "destructive",
      });
      return;
    }

    setSavingWorkspace(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          description: workspaceDescription.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to update workspace settings.");
      }
      toast({
        title: "Workspace updated",
        description: "Your workspace settings have been saved.",
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Failed to update workspace settings.",
        variant: "destructive",
      });
    } finally {
      setSavingWorkspace(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    setDeletingWorkspace(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete workspace.");
      }
      toast({
        title: "Workspace deleted",
        description: `"${workspace.name}" has been permanently deleted.`,
      });
      setDeleteDialogOpen(false);
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      toast({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Failed to delete workspace.",
        variant: "destructive",
      });
    } finally {
      setDeletingWorkspace(false);
    }
  };

  const handleStartOAuth = (platform: string) => {
    setRedirectingOAuth(platform);
    const slug = platform.toLowerCase();
    window.location.assign(
      `/api/oauth/${encodeURIComponent(slug)}/authorize?workspaceId=${encodeURIComponent(workspaceId)}`
    );
  };

  const handleConnectManualAccount = async () => {
    if (
      !connectForm.platformAccountId.trim() ||
      !connectForm.accountName.trim() ||
      !connectForm.accessToken.trim()
    ) {
      toast({
        title: "Missing fields",
        description: "Platform Account ID, Account Name, and Access Token are required.",
        variant: "destructive",
      });
      return;
    }

    setConnectingManual(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/social-accounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: connectForm.platform,
          platformAccountId: connectForm.platformAccountId.trim(),
          accountName: connectForm.accountName.trim(),
          accountUsername: connectForm.accountUsername.trim() || undefined,
          accessToken: connectForm.accessToken.trim(),
          refreshToken: connectForm.refreshToken.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to connect account.");
      }

      const created: SocialAccount = {
        id: data.id,
        platform: data.platform,
        platformAccountId: data.platformAccountId,
        accountName: data.accountName,
        accountUsername: data.accountUsername ?? null,
        tokenExpiresAt: data.tokenExpiresAt ?? null,
        scope: data.scope ?? null,
        status: data.status ?? "CONNECTED",
        ownerId: data.ownerId ?? currentUserId,
        owner: data.owner ?? {
          id: currentUserId,
          name: "You",
          email: "",
          image: null,
        },
        permissions: [],
      };
      setAccounts((prev) => [created, ...prev]);
      setConnectForm(EMPTY_MANUAL_FORM);
      setManualOpen(false);
      setConnectDialogOpen(false);
      toast({
        title: "Account connected",
        description: `${created.accountName} has been added to this workspace.`,
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Failed to connect account.",
        variant: "destructive",
      });
    } finally {
      setConnectingManual(false);
    }
  };

  const handleConfirmDisconnectAccount = async () => {
    if (!accountToDisconnect) return;
    setDisconnectingAccount(true);
    try {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/social-accounts/${accountToDisconnect.id}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to disconnect account.");
      }
      setAccounts((prev) => prev.filter((a) => a.id !== accountToDisconnect.id));
      toast({
        title: "Account disconnected",
        description: `${accountToDisconnect.accountName} has been removed from the workspace.`,
      });
      setAccountToDisconnect(null);
      router.refresh();
    } catch (err) {
      toast({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Failed to disconnect account.",
        variant: "destructive",
      });
    } finally {
      setDisconnectingAccount(false);
    }
  };

  const handleUpdatePermissions = async (
    accountId: string,
    userId: string,
    nextPermissions: {
      canRead: boolean;
      canWrite: boolean;
      canPublish: boolean;
      canManage: boolean;
    }
  ) => {
    const key = `${accountId}:${userId}`;
    setUpdatingPermKey(key);
    try {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/social-accounts/${accountId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, ...nextPermissions }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to update permissions.");
      }
      setAccounts((prev) =>
        prev.map((account) =>
          account.id !== accountId
            ? account
            : {
                ...account,
                permissions: account.permissions.map((perm) =>
                  perm.userId === userId ? { ...perm, ...nextPermissions } : perm
                ),
              }
        )
      );
      toast({
        title: "Permissions updated",
        description: "Account permissions have been saved.",
      });
    } catch (err) {
      toast({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Failed to update permissions.",
        variant: "destructive",
      });
    } finally {
      setUpdatingPermKey(null);
    }
  };

  const handleChangeMemberRole = async (member: Member, nextRole: string) => {
    if (member.role === nextRole) return;
    setUpdatingRoleUserId(member.userId);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/members`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: member.userId, role: nextRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to change member role.");
      }
      setMembers((prev) =>
        prev.map((m) => (m.userId === member.userId ? { ...m, role: nextRole } : m))
      );
      toast({
        title: "Role updated",
        description: `${member.user.name || member.user.email} is now ${nextRole.replace(/_/g, " ")}.`,
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Failed to change member role.",
        variant: "destructive",
      });
    } finally {
      setUpdatingRoleUserId(null);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!memberToRemove) return;
    setRemovingMember(true);
    try {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/members?userId=${encodeURIComponent(memberToRemove.userId)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to remove member.");
      }
      setMembers((prev) => prev.filter((m) => m.userId !== memberToRemove.userId));
      toast({
        title: "Member removed",
        description: `${memberToRemove.user.name || memberToRemove.user.email} was removed from the workspace.`,
      });
      setMemberToRemove(null);
      router.refresh();
    } catch (err) {
      toast({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Failed to remove member.",
        variant: "destructive",
      });
    } finally {
      setRemovingMember(false);
    }
  };

  const hasWorkspaceChanges =
    workspaceName.trim() !== workspace.name ||
    workspaceDescription.trim() !== (workspace.description || "");

  return (
    <div className="space-y-6">
      <UnifySettingsTabs active="workspace" workspaceId={workspaceId} />

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Settings</h2>
          <p className="text-white/50">Manage workspace settings and connected accounts</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="accounts">Social Accounts</TabsTrigger>
          <TabsTrigger value="members">Team Members</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Workspace Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="workspace-name">Workspace Name</Label>
                <Input
                  id="workspace-name"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  disabled={!canManageSettings || savingWorkspace}
                />
              </div>
              <div>
                <Label htmlFor="workspace-slug">Slug</Label>
                <Input id="workspace-slug" value={workspace.slug} disabled />
                <p className="mt-1 text-sm text-white/50">This cannot be changed</p>
              </div>
              <div>
                <Label htmlFor="workspace-description">Description</Label>
                <Input
                  id="workspace-description"
                  value={workspaceDescription}
                  onChange={(e) => setWorkspaceDescription(e.target.value)}
                  placeholder="Optional description"
                  disabled={!canManageSettings || savingWorkspace}
                />
              </div>
              <div>
                <Label>Owner</Label>
                <div className="mt-1 flex items-center gap-3">
                  <Badge variant="outline" className={cn(getStatusColor("ADMIN"), "text-xs")}>
                    Owner
                  </Badge>
                  <span className="text-sm text-white/70">
                    Workspace owner has full administrative access
                  </span>
                </div>
              </div>
              {canManageSettings && (
                <div className="pt-2">
                  <Button
                    onClick={() => void handleSaveWorkspace()}
                    disabled={!hasWorkspaceChanges || savingWorkspace}
                  >
                    {savingWorkspace ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    {savingWorkspace ? "Saving..." : "Save Changes"}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {isOwner && (
            <Card className="border-red-500/30">
              <CardHeader>
                <CardTitle className="text-red-400">Danger Zone</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="mb-4 text-white/50">
                  Once you delete this workspace, all posts, events, invitations, and connected accounts in it are permanently removed.
                </p>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setDeleteConfirmText("");
                    setDeleteDialogOpen(true);
                  }}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete Workspace
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="accounts" className="space-y-6">
          {oauthBanner && (
            <div
              role="status"
              className={cn(
                "flex items-start gap-2.5 rounded-xl border p-3.5 text-sm",
                oauthBanner.tone === "ok"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  : "border-red-500/30 bg-red-500/10 text-red-200"
              )}
            >
              {oauthBanner.tone === "ok" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              )}
              <p className="flex-1">{oauthBanner.text}</p>
              <button
                type="button"
                onClick={() => setOauthBanner(null)}
                aria-label="Dismiss message"
                className="rounded p-0.5 text-white/50 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <UnifySettingsTabs active="workspace" workspaceId={workspaceId} />

      <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium">Connected Social Accounts</h3>
            {canManageSocialAccounts && (
              <Button onClick={() => setConnectDialogOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Connect Account
              </Button>
            )}
          </div>

          {accounts.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Key className="mx-auto mb-4 h-12 w-12 text-white/20" />
                <h3 className="mb-2 text-lg font-medium">No accounts connected</h3>
                <p className="mb-4 text-white/50">
                  Connect your social media accounts via OAuth to start publishing content
                </p>
                {canManageSocialAccounts && (
                  <Button onClick={() => setConnectDialogOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Connect Account
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {accounts.map((account) => {
                const badgeStyle =
                  PLATFORM_BADGE_STYLES[account.platform] ?? "bg-white/10 text-white";
                return (
                  <Card key={account.id}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className={cn("p-3 rounded-xl shrink-0", badgeStyle)}>
                            {getPlatformIconComponent(account.platform)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate font-medium">{account.accountName}</p>
                              <Badge variant="outline" className={getStatusColor(account.status)}>
                                {account.status}
                              </Badge>
                            </div>
                            {account.accountUsername && (
                              <p className="truncate text-sm text-white/50">
                                @{account.accountUsername.replace(/^@/, "")}
                              </p>
                            )}
                            <p className="text-xs text-white/40">
                              Owned by {account.owner.name || account.owner.email}
                            </p>
                          </div>
                        </div>
                        {canManageSocialAccounts && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Manage ${account.accountName}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-80">
                              <DropdownMenuLabel>Account Permissions</DropdownMenuLabel>
                              {account.permissions.length === 0 ? (
                                <p className="px-2 py-1.5 text-xs text-white/45">
                                  No per-member permissions configured yet.
                                </p>
                              ) : (
                                account.permissions.map((perm) => {
                                  const busy =
                                    updatingPermKey === `${account.id}:${perm.userId}`;
                                  return (
                                    <DropdownMenuItem
                                      key={perm.id}
                                      onSelect={(e) => e.preventDefault()}
                                      className="flex flex-wrap items-center gap-2 px-2 py-2"
                                    >
                                      <AvatarComponent
                                        src={perm.user.image}
                                        name={perm.user.name}
                                        className="h-6 w-6"
                                      />
                                      <span className="truncate text-xs font-medium">
                                        {perm.user.name || perm.user.email}
                                      </span>
                                      <div className="ml-auto flex items-center gap-2">
                                        <label className="flex items-center gap-1 text-[11px]">
                                          <input
                                            type="checkbox"
                                            checked={perm.canRead}
                                            disabled
                                          />
                                          Read
                                        </label>
                                        <label className="flex items-center gap-1 text-[11px]">
                                          <input
                                            type="checkbox"
                                            checked={perm.canWrite}
                                            disabled={busy}
                                            onChange={(e) =>
                                              void handleUpdatePermissions(account.id, perm.userId, {
                                                canRead: perm.canRead,
                                                canWrite: e.target.checked,
                                                canPublish: perm.canPublish,
                                                canManage: perm.canManage,
                                              })
                                            }
                                          />
                                          Write
                                        </label>
                                        <label className="flex items-center gap-1 text-[11px]">
                                          <input
                                            type="checkbox"
                                            checked={perm.canPublish}
                                            disabled={busy}
                                            onChange={(e) =>
                                              void handleUpdatePermissions(account.id, perm.userId, {
                                                canRead: perm.canRead,
                                                canWrite: perm.canWrite,
                                                canPublish: e.target.checked,
                                                canManage: perm.canManage,
                                              })
                                            }
                                          />
                                          Publish
                                        </label>
                                        <label className="flex items-center gap-1 text-[11px]">
                                          <input
                                            type="checkbox"
                                            checked={perm.canManage}
                                            disabled={busy}
                                            onChange={(e) =>
                                              void handleUpdatePermissions(account.id, perm.userId, {
                                                canRead: perm.canRead,
                                                canWrite: perm.canWrite,
                                                canPublish: perm.canPublish,
                                                canManage: e.target.checked,
                                              })
                                            }
                                          />
                                          Manage
                                        </label>
                                      </div>
                                    </DropdownMenuItem>
                                  );
                                })
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setAccountToDisconnect(account)}
                                className="text-red-400 focus:text-red-300"
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Disconnect Account
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="members" className="space-y-6">
          <div>
            <h3 className="text-lg font-medium">Team Members</h3>
            <p className="text-white/50">
              Manage team members and their roles in the workspace
            </p>
          </div>
          <div className="space-y-3">
            {members.map((member) => {
              const isMemberOwner = member.userId === workspace.ownerId;
              const isSelf = member.userId === currentUserId;
              const canEditMember = canManageMembers && !isMemberOwner && !isSelf;
              const isBusyRole = updatingRoleUserId === member.userId;

              return (
                <Card key={member.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <AvatarComponent
                          src={member.user.image}
                          name={member.user.name}
                          className="h-10 w-10 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {member.user.name || member.user.email}
                          </p>
                          <p className="truncate text-sm text-white/50">
                            {member.user.email}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3">
                        <Badge variant="outline" className={getStatusColor(member.role)}>
                          {member.role.replace(/_/g, " ")}
                        </Badge>
                        {isMemberOwner && (
                          <Badge variant="secondary" className="text-xs">
                            Owner
                          </Badge>
                        )}
                        {isSelf && (
                          <Badge variant="secondary" className="text-xs">
                            You
                          </Badge>
                        )}
                        {canEditMember && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={isBusyRole}
                                aria-label={`Manage ${member.user.name || member.user.email}`}
                              >
                                {isBusyRole ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <MoreHorizontal className="h-4 w-4" />
                                )}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              <DropdownMenuLabel>Change Role</DropdownMenuLabel>
                              {ROLE_OPTIONS.map((role) => {
                                const selected = member.role === role.value;
                                return (
                                  <DropdownMenuItem
                                    key={role.value}
                                    disabled={isBusyRole || selected}
                                    onClick={() =>
                                      void handleChangeMemberRole(member, role.value)
                                    }
                                    className="flex items-center justify-between"
                                  >
                                    <span>{role.label}</span>
                                    {selected && (
                                      <Check className="h-3.5 w-3.5 text-accent-orange" />
                                    )}
                                  </DropdownMenuItem>
                                );
                              })}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setMemberToRemove(member)}
                                className="text-red-400 focus:text-red-300"
                              >
                                <Shield className="mr-2 h-4 w-4" />
                                Remove Member
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Connect Social Account Dialog */}
      <Dialog
        open={connectDialogOpen}
        onOpenChange={(open) => {
          setConnectDialogOpen(open);
          if (!open) {
            setManualOpen(false);
            setRedirectingOAuth(null);
          }
        }}
      >
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Connect Social Account</DialogTitle>
            <DialogDescription>
              Authorize a social account with OAuth to connect it directly to this workspace.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="oauth-platform">Platform</Label>
              <Select value={oauthPlatform} onValueChange={setOauthPlatform}>
                <SelectTrigger id="oauth-platform" className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLATFORM_OPTIONS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              className="w-full"
              disabled={redirectingOAuth !== null}
              onClick={() => handleStartOAuth(oauthPlatform)}
            >
              {redirectingOAuth === oauthPlatform ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ExternalLink className="mr-2 h-4 w-4" />
              )}
              {redirectingOAuth === oauthPlatform
                ? "Redirecting to provider..."
                : `Continue with ${
                    PLATFORM_OPTIONS.find((p) => p.value === oauthPlatform)?.label ??
                    oauthPlatform
                  } OAuth`}
            </Button>

            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setManualOpen((prev) => !prev)}
                aria-expanded={manualOpen}
                className="flex w-full items-center justify-between text-left text-xs font-medium text-white/60 transition-colors hover:text-white"
              >
                <span>Advanced: paste token manually</span>
                {manualOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              {manualOpen && (
                <div className="mt-3 space-y-3 rounded-lg border border-white/10 bg-white/[0.02] p-3">
                  <div>
                    <Label htmlFor="manual-platform">Platform</Label>
                    <Select
                      value={connectForm.platform}
                      onValueChange={(v) =>
                        setConnectForm({ ...connectForm, platform: v })
                      }
                    >
                      <SelectTrigger id="manual-platform" className="mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PLATFORM_OPTIONS.map((p) => (
                          <SelectItem key={p.value} value={p.value}>
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="platformAccountId">Platform Account ID</Label>
                    <Input
                      id="platformAccountId"
                      placeholder="e.g., 123456789"
                      value={connectForm.platformAccountId}
                      onChange={(e) =>
                        setConnectForm({
                          ...connectForm,
                          platformAccountId: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="accountName">Account Name</Label>
                    <Input
                      id="accountName"
                      placeholder="e.g., My Brand"
                      value={connectForm.accountName}
                      onChange={(e) =>
                        setConnectForm({ ...connectForm, accountName: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="accountUsername">Username (optional)</Label>
                    <Input
                      id="accountUsername"
                      placeholder="e.g., @mybrand"
                      value={connectForm.accountUsername}
                      onChange={(e) =>
                        setConnectForm({
                          ...connectForm,
                          accountUsername: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="accessToken">Access Token</Label>
                    <Input
                      id="accessToken"
                      type="password"
                      placeholder="Paste your access token"
                      value={connectForm.accessToken}
                      onChange={(e) =>
                        setConnectForm({ ...connectForm, accessToken: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="refreshToken">Refresh Token (optional)</Label>
                    <Input
                      id="refreshToken"
                      type="password"
                      placeholder="Paste your refresh token"
                      value={connectForm.refreshToken}
                      onChange={(e) =>
                        setConnectForm({
                          ...connectForm,
                          refreshToken: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setConnectForm(EMPTY_MANUAL_FORM);
                        setManualOpen(false);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleConnectManualAccount()}
                      disabled={connectingManual}
                    >
                      {connectingManual ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Key className="mr-2 h-4 w-4" />
                      )}
                      {connectingManual ? "Connecting..." : "Save Token"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConnectDialogOpen(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disconnect Account Confirmation Dialog */}
      <Dialog
        open={Boolean(accountToDisconnect)}
        onOpenChange={(open) => {
          if (!open && !disconnectingAccount) setAccountToDisconnect(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Disconnect {accountToDisconnect?.accountName}?</DialogTitle>
            <DialogDescription>
              This removes the {accountToDisconnect?.platform} account and its stored tokens from this workspace. You can reconnect it at any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={disconnectingAccount}
              onClick={() => setAccountToDisconnect(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={disconnectingAccount}
              onClick={() => void handleConfirmDisconnectAccount()}
            >
              {disconnectingAccount && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {disconnectingAccount ? "Disconnecting..." : "Disconnect"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Member Confirmation Dialog */}
      <Dialog
        open={Boolean(memberToRemove)}
        onOpenChange={(open) => {
          if (!open && !removingMember) setMemberToRemove(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              Remove {memberToRemove?.user.name || memberToRemove?.user.email}?
            </DialogTitle>
            <DialogDescription>
              They will lose access to this workspace and be unassigned from upcoming calendar events. Existing posts and events they created will be preserved.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={removingMember}
              onClick={() => setMemberToRemove(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={removingMember}
              onClick={() => void handleConfirmRemoveMember()}
            >
              {removingMember && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {removingMember ? "Removing..." : "Remove Member"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Workspace Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!open && !deletingWorkspace) setDeleteDialogOpen(false);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-red-400">Delete Workspace</DialogTitle>
            <DialogDescription>
              This action cannot be undone. Type{" "}
              <span className="font-mono font-semibold text-white">{workspace.name}</span>{" "}
              to confirm permanent deletion.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Label htmlFor="confirm-workspace-name" className="sr-only">
              Workspace name confirmation
            </Label>
            <Input
              id="confirm-workspace-name"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={workspace.name}
              disabled={deletingWorkspace}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deletingWorkspace}
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                deletingWorkspace || deleteConfirmText.trim() !== workspace.name.trim()
              }
              onClick={() => void handleDeleteWorkspace()}
            >
              {deletingWorkspace && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {deletingWorkspace ? "Deleting..." : "Delete Workspace"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
