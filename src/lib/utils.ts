import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: Date | string, options?: Intl.DateTimeFormatOptions) {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...options,
  });
}

export function formatDateTime(date: Date | string) {
  return new Date(date).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(date: Date | string) {
  const now = new Date();
  const then = new Date(date);
  const diffMs = now.getTime() - then.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDate(date);
}

export function getInitials(name: string | null | undefined) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

/**
 * Unified Warm Obsidian + CVD-safe status badge classes.
 * Always pair with an icon or explicit status label.
 */
export function getStatusColor(status: string) {
  const colors: Record<string, string> = {
    DRAFT: 'border-white/[0.1] bg-white/[0.04] text-[#a1a1aa]',
    PENDING_APPROVAL: 'border-[#f59e0b]/30 bg-[#f59e0b]/10 text-[#fbbf24]',
    APPROVED: 'border-[#22c55e]/30 bg-[#22c55e]/10 text-[#4ade80]',
    SCHEDULED: 'border-[#338ced]/35 bg-[#338ced]/12 text-[#7db8f5]',
    PUBLISHING: 'border-[#ff6200]/35 bg-[#ff6200]/12 text-[#ffae43]',
    PUBLISHED: 'border-[#00a888]/35 bg-[#00a888]/12 text-[#34d399]',
    FAILED: 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#f87171]',
    REJECTED: 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#f87171]',
    CANCELLED: 'border-white/[0.1] bg-white/[0.04] text-[#8b8b94]',
    CONNECTED: 'border-[#22c55e]/30 bg-[#22c55e]/10 text-[#4ade80]',
    DISCONNECTED: 'border-white/[0.1] bg-white/[0.04] text-[#8b8b94]',
    EXPIRED: 'border-[#f59e0b]/30 bg-[#f59e0b]/10 text-[#fbbf24]',
    ERROR: 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#f87171]',
    PENDING: 'border-[#f59e0b]/30 bg-[#f59e0b]/10 text-[#fbbf24]',
    ACCEPTED: 'border-[#22c55e]/30 bg-[#22c55e]/10 text-[#4ade80]',
    REVOKED: 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#f87171]',
    ADMIN: 'border-[#ff6200]/35 bg-[#ff6200]/12 text-[#ffae43]',
    MARKETING_MANAGER: 'border-[#338ced]/35 bg-[#338ced]/12 text-[#7db8f5]',
    CONTENT_CREATOR: 'border-[#00a888]/35 bg-[#00a888]/12 text-[#34d399]',
    REVIEWER: 'border-[#f59e0b]/30 bg-[#f59e0b]/10 text-[#fbbf24]',
  };
  return colors[status] || 'border-white/[0.1] bg-white/[0.04] text-[#a1a1aa]';
}

/**
 * Plain-text platform short code (zero raw OS emojis).
 * Prefer rendering `<PlatformLogo platform={platform} />` in React UI components.
 */
export function getPlatformIcon(platform: string) {
  const codes: Record<string, string> = {
    INSTAGRAM: 'IG',
    FACEBOOK: 'FB',
    LINKEDIN: 'IN',
    X: 'X',
    REDDIT: 'RD',
    YOUTUBE: 'YT',
  };
  return codes[platform.toUpperCase()] || 'WEB';
}
