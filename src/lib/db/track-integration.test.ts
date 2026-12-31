import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

import {
  DatabaseNotConfiguredError,
  getPostgresConnectionString,
  isDatabaseConfigured,
  isPostgresUrl,
  sql,
} from "@/lib/db/client";
import { getCurrentUserId, toPostgresUserId } from "@/lib/auth/current-user";
import { GET as getConnections } from "@/app/api/connections/route";
import { GET as getSettings } from "@/app/api/settings/route";
import { GET as getSetup } from "@/app/api/setup/route";
import { GET as getYouTubeTrends } from "@/app/api/trends/youtube/route";
import { GET as getWorkspaceAnalytics } from "@/app/api/analytics/workspace/route";

describe("Track A / Track B database separation & zero-login founder resolution", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe("PostgreSQL vs SQLite DATABASE_URL resolution", () => {
    it("treats SQLite file:./dev.db as not configured for Postgres when POSTGRES_URL is unset", async () => {
      process.env.DATABASE_URL = "file:./dev.db";
      delete process.env.POSTGRES_URL;

      expect(isPostgresUrl(process.env.DATABASE_URL)).toBe(false);
      expect(getPostgresConnectionString()).toBeNull();
      expect(isDatabaseConfigured()).toBe(false);

      await expect(sql()`select 1`).rejects.toBeInstanceOf(
        DatabaseNotConfiguredError
      );
    });

    it("prefers POSTGRES_URL over a SQLite DATABASE_URL", () => {
      process.env.DATABASE_URL = "file:./dev.db";
      process.env.POSTGRES_URL = "postgres://postgres:pass@localhost:5432/fedlabs";

      expect(isDatabaseConfigured()).toBe(true);
      expect(getPostgresConnectionString()).toBe(
        "postgres://postgres:pass@localhost:5432/fedlabs"
      );
    });

    it("falls back to DATABASE_URL when it uses postgresql:// or postgres://", () => {
      delete process.env.POSTGRES_URL;
      process.env.DATABASE_URL = "postgresql://user:pass@db.example.com/app";

      expect(isDatabaseConfigured()).toBe(true);
      expect(getPostgresConnectionString()).toBe(
        "postgresql://user:pass@db.example.com/app"
      );
    });
  });

  describe("current-user zero-login resolution", () => {
    it("maps arbitrary IDs deterministically to a valid RFC 4122 UUID and preserves UUIDs", () => {
      const uuid = "123e4567-e89b-12d3-a456-426614174000";
      expect(toPostgresUserId(uuid)).toBe(uuid);

      const mapped1 = toPostgresUserId("cm4abc123def456ghi789");
      const mapped2 = toPostgresUserId("cm4abc123def456ghi789");
      expect(mapped1).toBe(mapped2);
      expect(mapped1).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
      );
    });

    it("resolves LOCAL_USER_ID when set and falls back deterministically without requiring auth", async () => {
      process.env.DATABASE_URL = "file:./dev.db";
      delete process.env.POSTGRES_URL;
      process.env.LOCAL_USER_ID = "123e4567-e89b-12d3-a456-426614174000";

      const explicitId = await getCurrentUserId();
      expect(explicitId).toBe("123e4567-e89b-12d3-a456-426614174000");

      delete process.env.LOCAL_USER_ID;
      delete process.env.LOCAL_USER_EMAIL;
      const fallbackId = await getCurrentUserId();
      expect(fallbackId).toBe(toPostgresUserId("founder@fedlabs.local"));
    });
  });

  describe("Graceful degradation with SQLite DATABASE_URL and no POSTGRES_URL", () => {
    beforeEach(() => {
      process.env.DATABASE_URL = "file:./dev.db";
      delete process.env.POSTGRES_URL;
      delete process.env.LOCAL_USER_ID;
    });

    it("returns honest not-configured responses across Track A APIs without crashing pg.Pool", async () => {
      const connRes = await getConnections();
      expect(connRes.status).toBe(200);
      expect(await connRes.json()).toEqual({
        connections: [],
        databaseReady: false,
      });

      const settingsRes = await getSettings();
      expect(settingsRes.status).toBe(200);
      const settingsData = await settingsRes.json();
      expect(settingsData.databaseReady).toBe(false);

      const setupRes = await getSetup();
      expect(setupRes.status).toBe(200);
      const setupData = await setupRes.json();
      expect(setupData.core.database).toBe(false);
      expect(setupData.core.localUser).toBe(true);
      expect(setupData.core.missingEnv).toContain("POSTGRES_URL");

      const trendsRes = await getYouTubeTrends(
        new NextRequest("http://localhost:3001/api/trends/youtube?region=IN")
      );
      expect(trendsRes.status).toBe(200);
      expect(await trendsRes.json()).toEqual({
        state: "not_configured",
        reason: "POSTGRES_URL is not set.",
      });

      const analyticsRes = await getWorkspaceAnalytics();
      expect(analyticsRes.status).toBe(200);
      expect(await analyticsRes.json()).toEqual({
        state: "not_configured",
        reason: "POSTGRES_URL is not set.",
        accounts: [],
        totals: null,
      });
    });
  });
});
