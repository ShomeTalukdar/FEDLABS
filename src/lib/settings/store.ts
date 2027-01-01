import "server-only";

import { decryptSecret, encryptSecret } from "@/lib/crypto/secret-box";
import { isDatabaseConfigured, sql } from "@/lib/db/client";

/**
 * Encrypted application settings: provider client ids/secrets and the Gemini
 * API key, settable from the Settings page instead of a redeploy.
 *
 * Design rules, all of them load-bearing:
 *
 * 1. Values are encrypted at rest with the same AES-256-GCM box as OAuth
 *    tokens. The key lives in the environment, never in this table, so a
 *    database dump alone reveals nothing.
 *
 * 2. The AAD binds each ciphertext to its KEY NAME. Moving the Gemini API key
 *    into the GOOGLE_CLIENT_SECRET row fails to decrypt rather than silently
 *    working - the same protection the token store gets.
 *
 * 3. Nothing here ever returns a secret to a browser. The API exposes only
 *    whether a setting is configured and where it came from. There is no
 *    reveal endpoint and no masked preview, because a masked preview still
 *    leaks length and prefix.
 *
 * 4. Environment variables WIN over the database. An operator who set a real
 *    env var should not have it silently overridden by something typed into a
 *    form, and it keeps production deployments authoritative.
 */

/** Settings that may be stored. Unknown keys are rejected, so this list is an
 *  allowlist - a caller cannot use this table as arbitrary storage. */
export const SETTING_KEYS = [
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "REDDIT_CLIENT_ID",
  "REDDIT_CLIENT_SECRET",
  "X_CLIENT_ID",
  "X_CLIENT_SECRET",
  "LINKEDIN_CLIENT_ID",
  "LINKEDIN_CLIENT_SECRET",
  "FACEBOOK_APP_ID",
  "FACEBOOK_APP_SECRET",
  "INSTAGRAM_APP_ID",
  "INSTAGRAM_APP_SECRET",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "OPENROUTER_API_KEY",
  "OPENROUTER_MODEL",
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

/**
 * Settings that are configuration, not credentials (model slugs). Their
 * effective value may be shown in the UI; every other key is treated as a
 * secret and only its configured/unset status is ever exposed.
 */
export const PUBLIC_SETTING_KEYS = ["GEMINI_MODEL", "OPENROUTER_MODEL"] as const;

export type PublicSettingKey = (typeof PUBLIC_SETTING_KEYS)[number];

/** Defaults applied when a setting is in neither the environment nor the store. */
export const SETTING_DEFAULTS: Partial<Record<SettingKey, string>> = {
  OPENROUTER_MODEL: "anthropic/claude-sonnet-5.6",
};

export function isSettingKey(value: string): value is SettingKey {
  return (SETTING_KEYS as readonly string[]).includes(value);
}

/** Binds ciphertext to the setting it belongs to. See rule 2 above. */
function settingAad(key: SettingKey): string {
  return `app_setting:${key}`;
}

/** In-process cache so one request does not re-query per lookup. */
let cache: Map<string, string> | null = null;
let cachedAt = 0;
const CACHE_MS = 5_000;

export function invalidateSettingsCache(): void {
  cache = null;
  cachedAt = 0;
}

async function loadAll(): Promise<Map<string, string>> {
  if (cache && Date.now() - cachedAt < CACHE_MS) return cache;

  const next = new Map<string, string>();

  if (isDatabaseConfigured()) {
    try {
      const rows = (await sql()`
        select key, value_enc from app_settings
      `) as { key: string; value_enc: string }[];

      for (const row of rows) {
        if (!isSettingKey(row.key)) continue;
        try {
          next.set(row.key, decryptSecret(row.value_enc, settingAad(row.key)));
        } catch {
          // A row that will not decrypt is treated as absent rather than
          // crashing every page - happens after a key rotation that dropped
          // the old key version.
          console.error(`[settings] could not decrypt ${row.key}`);
        }
      }
    } catch (error) {
      // Table missing (migration not run) is not fatal: env vars still work.
      console.error("[settings] could not read app_settings", error);
    }
  }

  cache = next;
  cachedAt = Date.now();
  return next;
}

/** Resolve a setting: environment first, then the encrypted store. */
export async function getSetting(key: SettingKey): Promise<string | null> {
  const fromEnv = process.env[key];
  if (fromEnv) return fromEnv;

  const all = await loadAll();
  return all.get(key) ?? null;
}

/** Resolve a setting, falling back to its documented default (if any). */
export async function getSettingWithDefault(
  key: SettingKey
): Promise<string | null> {
  return (await getSetting(key)) ?? SETTING_DEFAULTS[key] ?? null;
}

/**
 * Effective values of the NON-secret settings only. Safe to return to the
 * browser: it is typed to PUBLIC_SETTING_KEYS, so a secret cannot leak here.
 */
export async function getPublicSettingValues(): Promise<
  Record<PublicSettingKey, string | null>
> {
  const out = {} as Record<PublicSettingKey, string | null>;
  for (const key of PUBLIC_SETTING_KEYS) {
    out[key] = await getSettingWithDefault(key);
  }
  return out;
}

/** Where a setting came from - shown in the UI so the source is never a mystery. */
export type SettingSource = "env" | "database" | "unset";

export async function describeSettings(): Promise<
  Record<SettingKey, SettingSource>
> {
  const all = await loadAll();
  const out = {} as Record<SettingKey, SettingSource>;

  for (const key of SETTING_KEYS) {
    out[key] = process.env[key] ? "env" : all.has(key) ? "database" : "unset";
  }

  return out;
}

/** Store a setting. An empty value deletes it. */
export async function putSetting(key: SettingKey, value: string): Promise<void> {
  const trimmed = value.trim();

  if (trimmed.length === 0) {
    await sql()`delete from app_settings where key = ${key}`;
    invalidateSettingsCache();
    return;
  }

  const encrypted = encryptSecret(trimmed, settingAad(key));

  await sql()`
    insert into app_settings (key, value_enc, updated_at)
    values (${key}, ${encrypted}, now())
    on conflict (key) do update
      set value_enc = excluded.value_enc,
          updated_at = now()
  `;

  invalidateSettingsCache();
}
