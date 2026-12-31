"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowsClockwise,
  CheckCircle,
  CircleNotch,
  Clock,
  EnvelopeSimpleOpen,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { UnifyLogo } from "@/components/brand/UnifyLogo";
import { cn, getStatusColor } from "@/lib/utils";

interface InvitationData {
  id: string;
  email: string;
  maskedEmail: string;
  recipientName?: string | null;
  message?: string | null;
  role: string;
  permissions: Record<string, unknown>;
  permissionLabels?: string[];
  workspace: { id: string; name: string; slug: string };
  sender: { id: string; name: string | null; email: string; image: string | null };
  expiresAt: string;
  otpVerified: boolean;
  otpVerifiedAt?: string | null;
  otpExpiresAt?: string | null;
  resendAvailableAt?: string | null;
  otpRemainingAttempts?: number;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function InvitePage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const [invitation, setInvitation] = useState<InvitationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rejected, setRejected] = useState(false);
  const [actionLoading, setActionLoading] = useState<"accept" | "reject" | null>(null);

  // OTP state
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpSuccess, setOtpSuccess] = useState<string | null>(null);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState<number>(0);
  const [cooldownSecondsLeft, setCooldownSecondsLeft] = useState<number>(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    async function fetchInvitation() {
      try {
        const res = await fetch(`/api/invitations/${token}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to fetch invitation");
        }
        setInvitation(data);
        if (data.otpVerified) {
          setOtpSuccess("Your email has been verified.");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load invitation");
      } finally {
        setLoading(false);
      }
    }
    fetchInvitation();
  }, [token]);

  // Live 1-second timer for OTP expiration & resend cooldown
  useEffect(() => {
    if (!invitation) return;

    const computeTimers = () => {
      const now = Date.now();
      if (invitation.otpExpiresAt) {
        const expMs = new Date(invitation.otpExpiresAt).getTime();
        setOtpSecondsLeft(Math.max(0, Math.ceil((expMs - now) / 1000)));
      } else {
        setOtpSecondsLeft(0);
      }
      if (invitation.resendAvailableAt) {
        const cdMs = new Date(invitation.resendAvailableAt).getTime();
        setCooldownSecondsLeft(Math.max(0, Math.ceil((cdMs - now) / 1000)));
      } else {
        setCooldownSecondsLeft(0);
      }
    };

    computeTimers();
    const timer = setInterval(computeTimers, 1000);
    return () => clearInterval(timer);
  }, [invitation]);

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, "");
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      if (otpError) setOtpError(null);
      return;
    }

    if (cleaned.length > 1) {
      const slice = cleaned.slice(0, 6).split("");
      setDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < 6; i++) {
          next[i] = slice[i] || "";
        }
        return next;
      });
      const focusIdx = Math.min(slice.length, 5);
      inputRefs.current[focusIdx]?.focus();
      if (otpError) setOtpError(null);
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (otpError) setOtpError(null);

    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      setDigits((prev) => {
        const next = [...prev];
        next[index - 1] = "";
        return next;
      });
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const chars = pasted.split("");
    setDigits(() => Array.from({ length: 6 }, (_, i) => chars[i] || ""));
    if (otpError) setOtpError(null);
    const focusIdx = Math.min(Math.max(chars.length - 1, 0), 5);
    inputRefs.current[focusIdx]?.focus();
  };

  const otpCode = digits.join("");
  const isOtpComplete = otpCode.length === 6 && /^\d{6}$/.test(otpCode);

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!invitation || !isOtpComplete || verifyLoading) return;

    setOtpError(null);
    setOtpSuccess(null);
    setVerifyLoading(true);
    try {
      const res = await fetch("/api/invitations/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, otp: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid verification code");
      }

      setOtpSuccess(data.message || "Email verified! You can now join your team.");
      setInvitation((prev) =>
        prev
          ? {
              ...prev,
              otpVerified: true,
              otpVerifiedAt: new Date().toISOString(),
            }
          : prev
      );
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : "Failed to verify code");
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!invitation || resendLoading || cooldownSecondsLeft > 0) return;

    setOtpError(null);
    setOtpSuccess(null);
    setResendLoading(true);
    try {
      const res = await fetch("/api/invitations/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to resend verification code");
      }

      setDigits(["", "", "", "", "", ""]);
      setInvitation((prev) =>
        prev
          ? {
              ...prev,
              otpExpiresAt: data.otpExpiresAt,
              resendAvailableAt: data.resendAvailableAt,
            }
          : prev
      );
      setOtpSuccess(
        `A new 6-digit verification code has been emailed to ${data.maskedEmail || invitation.maskedEmail}.`
      );
      inputRefs.current[0]?.focus();
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : "Failed to resend code");
    } finally {
      setResendLoading(false);
    }
  };

  const handleAction = async (action: "accept" | "reject") => {
    if (!invitation) return;
    setError(null);
    setActionLoading(action);
    try {
      const res = await fetch(`/api/invitations/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.requiresOtp) {
          setInvitation((prev) => (prev ? { ...prev, otpVerified: false } : prev));
        }
        throw new Error(data.error || "Failed to process invitation");
      }
      if (data.success && action === "accept") {
        router.push(`/dashboard/${data.workspace.id}`);
        router.refresh();
      } else if (data.success && action === "reject") {
        setRejected(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process invitation");
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center">
        <CircleNotch size={36} className="animate-spin text-[#ff6200]" />
      </div>
    );
  }

  if (rejected) {
    return (
      <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex items-center justify-center px-4">
        <Card className="w-full max-w-md border-white/[0.08] bg-[#111113]">
          <CardContent className="pt-6 text-center space-y-4">
            <UnifyLogo size={44} className="mx-auto" />
            <CardTitle className="font-display text-2xl tracking-[-0.03em]">
              Invitation Declined
            </CardTitle>
            <CardDescription className="text-[#a1a1aa]">
              You have declined the invitation to join{" "}
              <span className="text-white font-medium">{invitation?.workspace.name}</span>.
            </CardDescription>
            <Button variant="outline" className="w-full" onClick={() => router.push("/dashboard")}>
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error && !invitation) {
    return (
      <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex items-center justify-center px-4">
        <Card className="w-full max-w-md border-white/[0.08] bg-[#111113]">
          <CardContent className="pt-6">
            <div className="text-center space-y-3">
              <UnifyLogo size={44} className="mx-auto mb-2" />
              <CardTitle className="font-display text-2xl tracking-[-0.03em]">
                Invitation Unavailable
              </CardTitle>
              <CardDescription className="text-[#a1a1aa]">{error}</CardDescription>
              <Button
                variant="outline"
                className="mt-4 w-full"
                onClick={() => router.push("/dashboard")}
              >
                Go to Dashboard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!invitation) return null;

  const isExpired = new Date(invitation.expiresAt) <= new Date();
  const isOtpExpired = !invitation.otpExpiresAt || otpSecondsLeft <= 0;

  // Step 1: Email OTP Verification Screen
  if (!invitation.otpVerified) {
    return (
      <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md border-white/[0.08] bg-[#111113] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)]">
          <CardHeader className="text-center space-y-2">
            <UnifyLogo size={44} className="mx-auto mb-2" />
            <div className="inline-flex items-center justify-center gap-1.5 mx-auto rounded-full border border-[#ff6200]/30 bg-[#ff6200]/10 px-3 py-1 font-mono text-[11px] font-medium text-[#ff9a52]">
              <EnvelopeSimpleOpen size={14} weight="fill" />
              <span>Team Invitation Security Check</span>
            </div>
            <CardTitle className="font-display text-2xl tracking-[-0.03em] pt-1">
              Verify Your Email
            </CardTitle>
            <CardDescription className="text-[#a1a1aa]">
              We&apos;ve sent a 6-digit verification code to your registered email address.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="rounded-xl border border-white/[0.08] bg-[#09090b] p-3.5 text-center space-y-1">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#71717a]">
                Verification email sent to
              </p>
              <p className="font-mono text-sm font-semibold text-[#f4f4f5]">
                {invitation.maskedEmail || invitation.email}
              </p>
              <p className="text-xs text-[#a1a1aa]">
                Joining{" "}
                <span className="text-white font-medium">{invitation.workspace.name}</span> as{" "}
                <span className="text-[#ff9a52] font-medium">
                  {invitation.role.replace(/_/g, " ")}
                </span>
              </p>
            </div>

            {isExpired ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3.5 text-sm text-amber-200">
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                <span>
                  This invitation has expired. Ask a workspace admin to resend your invitation.
                </span>
              </div>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#a1a1aa] font-medium">Enter 6-digit code</span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-mono tabular-nums",
                        isOtpExpired ? "text-rose-400" : "text-[#a1a1aa]"
                      )}
                    >
                      <Clock size={13} weight="fill" />
                      {isOtpExpired
                        ? "Code expired"
                        : `Expires in ${formatCountdown(otpSecondsLeft)}`}
                    </span>
                  </div>

                  <div
                    className="grid grid-cols-6 gap-2 sm:gap-2.5"
                    role="group"
                    aria-label="6-digit verification code"
                  >
                    {digits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          inputRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={index === 0 ? "one-time-code" : "off"}
                        maxLength={6}
                        aria-label={`Digit ${index + 1}`}
                        value={digit}
                        disabled={verifyLoading || resendLoading}
                        onChange={(e) => handleDigitChange(index, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(index, e)}
                        onPaste={handleDigitPaste}
                        onFocus={(e) => e.target.select()}
                        className={cn(
                          "h-12 sm:h-14 w-full rounded-xl border bg-[#09090b] text-center font-mono text-xl sm:text-2xl font-bold tabular-nums text-[#f4f4f5] transition-all",
                          "focus:outline-none focus:ring-2 focus:ring-[#ff6200] focus:border-[#ff6200]",
                          "disabled:opacity-50",
                          otpError
                            ? "border-rose-500/50"
                            : digit
                              ? "border-[#ff6200]/65"
                              : "border-white/[0.12]"
                        )}
                      />
                    ))}
                  </div>
                </div>

                {otpError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-rose-300"
                  >
                    <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
                    <span>{otpError}</span>
                  </div>
                )}

                {otpSuccess && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-[#00a888]/35 bg-[#00a888]/12 px-3.5 py-2.5 text-xs sm:text-sm text-[#2dd4b6]"
                  >
                    <CheckCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
                    <span>{otpSuccess}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full bg-[#ff6200] text-[#09090b] font-semibold hover:bg-[#ff7a26]"
                  disabled={!isOtpComplete || verifyLoading || isOtpExpired}
                >
                  {verifyLoading ? (
                    <>
                      <CircleNotch size={16} className="mr-2 animate-spin" />
                      Verifying OTP...
                    </>
                  ) : (
                    "Verify OTP"
                  )}
                </Button>

                <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                  <span className="text-[#71717a]">Didn&apos;t receive the code?</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleResendOtp}
                    disabled={resendLoading || cooldownSecondsLeft > 0 || verifyLoading}
                    className="h-auto px-2 py-1 font-mono text-[#ff9a52] hover:text-[#ffae43] hover:bg-[#ff6200]/10"
                  >
                    {resendLoading ? (
                      <>
                        <CircleNotch size={13} className="mr-1.5 animate-spin" />
                        Sending...
                      </>
                    ) : cooldownSecondsLeft > 0 ? (
                      `Resend OTP (${cooldownSecondsLeft}s)`
                    ) : (
                      <>
                        <ArrowsClockwise size={13} weight="bold" className="mr-1.5" />
                        Resend OTP
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Step 2: Verified Email -> Accept & Join Workspace
  return (
    <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-lg border-white/[0.08] bg-[#111113] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)]">
        <CardHeader className="text-center">
          <UnifyLogo size={44} className="mx-auto mb-4" />
          <div className="inline-flex items-center justify-center gap-1.5 mx-auto mb-2 rounded-full border border-[#00a888]/35 bg-[#00a888]/12 px-3 py-1 font-mono text-[11px] font-medium text-[#2dd4b6]">
            <CheckCircle size={14} weight="fill" />
            <span>Email Verified</span>
          </div>
          <CardTitle className="font-display text-2xl tracking-[-0.03em]">
            Workspace Invitation
          </CardTitle>
          <CardDescription className="text-[#a1a1aa]">
            {invitation.recipientName
              ? `Hi ${invitation.recipientName}, your email is verified and your invite is ready`
              : "Your email is verified and your team invitation is ready"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {otpSuccess && (
            <div className="flex items-start gap-2 rounded-lg border border-[#00a888]/35 bg-[#00a888]/12 px-3.5 py-2.5 text-xs sm:text-sm text-[#2dd4b6]">
              <CheckCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{otpSuccess}</span>
            </div>
          )}

          <div className="rounded-xl border border-white/[0.08] bg-[#09090b] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[#71717a]">Workspace</span>
              <span className="font-semibold text-[#f4f4f5]">{invitation.workspace.name}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[#71717a]">Invited by</span>
              <span className="font-medium text-[#f4f4f5]">
                {invitation.sender.name || invitation.sender.email}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[#71717a]">Verified email</span>
              <span className="font-mono text-xs text-[#d4d4d8]">{invitation.email}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[#71717a]">Assigned role</span>
              <Badge variant="outline" className={getStatusColor(invitation.role)}>
                {invitation.role.replace(/_/g, " ")}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[#71717a]">Expires</span>
              <span className="font-mono text-xs tabular-nums text-[#d4d4d8]">
                {new Date(invitation.expiresAt).toLocaleString()}
              </span>
            </div>
          </div>

          {invitation.message && (
            <div className="rounded-xl border-l-2 border-[#ff6200] bg-[#17171a] px-4 py-3 text-sm text-[#d4d4d8] italic">
              &ldquo;{invitation.message}&rdquo;
            </div>
          )}

          {invitation.permissionLabels && invitation.permissionLabels.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-wider text-[#8b8b94]">
                <ShieldCheck size={14} weight="fill" className="text-[#ff6200]" />
                Included Permissions
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#d4d4d8]">
                {invitation.permissionLabels.map((label) => (
                  <li key={label} className="flex items-center gap-1.5">
                    <CheckCircle size={14} weight="fill" className="text-[#00a888] shrink-0" />
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {isExpired && (
            <div className="flex items-start gap-2 text-sm text-amber-200 bg-amber-400/10 border border-amber-400/30 p-3 rounded-lg">
              <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
              <span>
                This invitation has expired. Ask a workspace admin to resend a fresh invitation link.
              </span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 text-sm text-rose-300 bg-rose-500/10 border border-rose-500/30 p-3 rounded-lg">
              <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => handleAction("reject")}
              disabled={actionLoading !== null || isExpired}
            >
              {actionLoading === "reject" ? "Rejecting..." : "Reject"}
            </Button>
            <Button
              className="flex-1 bg-[#ff6200] text-[#09090b] font-semibold hover:bg-[#ff7a26]"
              onClick={() => handleAction("accept")}
              disabled={actionLoading !== null || isExpired}
            >
              {actionLoading === "accept" ? (
                <>
                  <CircleNotch size={16} className="mr-2 animate-spin" />
                  Joining Team...
                </>
              ) : (
                "Accept & Join Workspace"
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
