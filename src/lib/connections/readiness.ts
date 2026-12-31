import "server-only";

import type { PlatformId } from "@/types/connections";
import { isDatabaseConfigured } from "@/lib/db/client";
import { PLATFORM_ORDER } from "./platforms";
import { getAdapter } from "@/lib/oauth/registry";
import { getSetting, isSettingKey } from "@/lib/settings/store";

export type PlatformReadiness = {
  platform: PlatformId;
  /** An OAuth adapter exists in the registry. */
  adapterReady: boolean;
  /** Both client id and secret are present in the environment. */
  credentialsReady: boolean;
  /** Env var names still missing, for the setup checklist. */
  missingEnv: string[];
  /** True only when this platform can actually start an OAuth flow. */
  connectable: boolean;
};

export type SetupReadiness = {
  /** Shared infrastructure, needed before ANY platform can connect. */
  core: {
    database: boolean;
    encryptionKey: boolean;
    redirectBaseUrl: boolean;
    localUser: boolean;
    missingEnv: string[];
  };
  platforms: PlatformReadiness[];
  /** True when at least one platform can be connected right now. */
  anyConnectable: boolean;
};

const PLATFORM_ENV: Record<PlatformId, string[]> = {
  youtube: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  facebook: ["FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET"],
  reddit: ["REDDIT_CLIENT_ID", "REDDIT_CLIENT_SECRET"],
  x: ["X_CLIENT_ID", "X_CLIENT_SECRET"],
  linkedin: ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"],
  instagram: ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"],
};

const CORE_ENV = {
  encryptionKey: ["TOKEN_ENC_KEY_V1"],
  redirectBaseUrl: ["OAUTH_REDIRECT_BASE_URL"],
} as const;

function isSet(name: string): boolean {
  const value = process.env[name];
  return typeof value === "string" && value.trim().length > 0;
}

function missingFrom(names: readonly string[]): string[] {
  return names.filter((name) => !isSet(name));
}

async function missingCredentials(names: readonly string[]): Promise<string[]> {
  const missing: string[] = [];
  for (const name of names) {
    if (isSet(name)) continue;
    const stored = isSettingKey(name) ? await getSetting(name) : null;
    if (!stored) missing.push(name);
  }
  return missing;
}

export async function getSetupReadiness(): Promise<SetupReadiness> {
  const databaseReady = isDatabaseConfigured();
  const userReady = true;

  const coreMissing = [
    ...(databaseReady ? [] : ["POSTGRES_URL"]),
    ...missingFrom(CORE_ENV.encryptionKey),
    ...missingFrom(CORE_ENV.redirectBaseUrl),
  ];

  const core = {
    database: databaseReady,
    encryptionKey: missingFrom(CORE_ENV.encryptionKey).length === 0,
    redirectBaseUrl: missingFrom(CORE_ENV.redirectBaseUrl).length === 0,
    localUser: userReady,
    missingEnv: coreMissing,
  };

  const coreReady = coreMissing.length === 0;

  const platforms = await Promise.all(
    PLATFORM_ORDER.map<Promise<PlatformReadiness>>(async (platform) => {
      const adapterReady = getAdapter(platform) !== null;
      const missingEnv = await missingCredentials(PLATFORM_ENV[platform]);
      const credentialsReady = missingEnv.length === 0;

      return {
        platform,
        adapterReady,
        credentialsReady,
        missingEnv,
        connectable: adapterReady && credentialsReady && coreReady,
      };
    })
  );

  return {
    core,
    platforms,
    anyConnectable: platforms.some((p) => p.connectable),
  };
}
