import "server-only";

import { createHash } from "node:crypto";
import { isDatabaseConfigured, sql } from "@/lib/db/client";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_LOCAL_EMAIL = "founder@fedlabs.local";
const DEFAULT_LOCAL_NAME = "Founder";

/**
 * Deterministically maps any non-UUID user ID (such as Prisma's cuid or a
 * local email identifier) to a valid RFC 4122 v5-shaped UUID so PostgreSQL
 * `uuid` foreign keys accept it.
 */
export function toPostgresUserId(rawId: string): string {
  if (UUID_RE.test(rawId)) return rawId.toLowerCase();
  const digest = createHash("sha256")
    .update(`fedlabs-user:${rawId}`)
    .digest();
  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = digest.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function ensurePostgresUser(user: {
  id: string;
  email: string;
  displayName: string;
}): Promise<string> {
  if (!isDatabaseConfigured()) return user.id;

  const query = sql();

  const existing = await query<{ id: string }>`
    select id from users
    where id = ${user.id}::uuid or lower(email) = lower(${user.email})
    limit 1
  `;
  if (existing[0]?.id) {
    return existing[0].id;
  }

  await query`
    insert into users (id, email, display_name)
    values (${user.id}::uuid, ${user.email}, ${user.displayName})
    on conflict do nothing
  `;

  const resolved = await query<{ id: string }>`
    select id from users
    where id = ${user.id}::uuid or lower(email) = lower(${user.email})
    limit 1
  `;

  return resolved[0]?.id ?? user.id;
}

/**
 * Resolves the Postgres user ID for Growth Engine routes (connections, trends,
 * analytics, Reddit automation) without requiring a login session.
 *
 * Uses `LOCAL_USER_ID` when configured, or falls back to a deterministic UUID
 * derived from `LOCAL_USER_EMAIL || "founder@fedlabs.local"`, upserting the
 * matching row in Postgres `users` on first access.
 */
export async function getCurrentUserId(): Promise<string> {
  const email =
    process.env.LOCAL_USER_EMAIL?.trim().toLowerCase() || DEFAULT_LOCAL_EMAIL;
  const displayName =
    process.env.LOCAL_USER_NAME?.trim() || DEFAULT_LOCAL_NAME;
  const rawId = process.env.LOCAL_USER_ID?.trim() || email;
  const pgId = toPostgresUserId(rawId);

  return ensurePostgresUser({ id: pgId, email, displayName });
}
