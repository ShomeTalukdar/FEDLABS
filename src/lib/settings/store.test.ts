import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const sqlQuery = vi.fn();
vi.mock("@/lib/db/client", () => ({
  isDatabaseConfigured: vi.fn(() => false),
  sql: vi.fn(() => sqlQuery),
}));

vi.mock("@/lib/crypto/secret-box", () => ({
  encryptSecret: vi.fn((v: string) => `enc:${v}`),
  decryptSecret: vi.fn((v: string) => v.replace(/^enc:/, "")),
}));

import {
  describeSettings,
  getPublicSettingValues,
  getSetting,
  getSettingWithDefault,
  invalidateSettingsCache,
  isSettingKey,
} from "./store";

const KEYS = ["OPENROUTER_API_KEY", "OPENROUTER_MODEL"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  invalidateSettingsCache();
  sqlQuery.mockReset();
});

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("settings store without Postgres", () => {
  it("allowlists the OpenRouter keys", () => {
    expect(isSettingKey("OPENROUTER_API_KEY")).toBe(true);
    expect(isSettingKey("OPENROUTER_MODEL")).toBe(true);
  });

  it("falls back to process.env and never queries app_settings", async () => {
    process.env.OPENROUTER_API_KEY = "sk-or-from-env";
    expect(await getSetting("OPENROUTER_API_KEY")).toBe("sk-or-from-env");

    delete process.env.OPENROUTER_API_KEY;
    expect(await getSetting("OPENROUTER_API_KEY")).toBeNull();
    expect(sqlQuery).not.toHaveBeenCalled();
  });

  it("applies the default model and lets the env override it", async () => {
    expect(await getSettingWithDefault("OPENROUTER_MODEL")).toBe(
      "anthropic/claude-sonnet-5.6"
    );
    process.env.OPENROUTER_MODEL = "openai/gpt-5.4-mini";
    expect(await getSettingWithDefault("OPENROUTER_MODEL")).toBe("openai/gpt-5.4-mini");
  });

  it("describes sources and exposes only non-secret values", async () => {
    process.env.OPENROUTER_API_KEY = "sk-or-from-env";
    const sources = await describeSettings();
    expect(sources.OPENROUTER_API_KEY).toBe("env");
    expect(sources.OPENROUTER_MODEL).toBe("unset");

    const values = await getPublicSettingValues();
    expect(values).toEqual({
      GEMINI_MODEL: process.env.GEMINI_MODEL ?? null,
      OPENROUTER_MODEL: "anthropic/claude-sonnet-5.6",
    });
    expect(JSON.stringify(values)).not.toContain("sk-or-from-env");
  });
});
