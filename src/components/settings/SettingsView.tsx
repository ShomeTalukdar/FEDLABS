"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  FloppyDisk,
  CheckCircle,
  Warning,
  Sparkle,
  LockKey,
  ChatCircleDots,
} from "@phosphor-icons/react";

import { PageHeader } from "@/components/app/PageHeader";
import { PlatformLogo } from "@/components/connections/PlatformLogo";
import { UnifySettingsTabs } from "@/components/unify-shell/UnifySettingsTabs";
import type { PlatformId } from "@/types/connections";

type SettingSource = "env" | "database" | "unset";
type Status = Record<string, SettingSource>;
/** Effective values of NON-secret settings only (model slugs). */
type PublicValues = Partial<Record<"GEMINI_MODEL" | "OPENROUTER_MODEL", string | null>>;

const DEFAULT_OPENROUTER_MODEL = "anthropic/claude-sonnet-5.6";

const PLATFORM_FIELDS: {
  platform: PlatformId;
  name: string;
  idKey: string;
  secretKey: string;
  console: string;
  consoleLabel: string;
}[] = [
  {
    platform: "youtube",
    name: "YouTube (Google)",
    idKey: "GOOGLE_CLIENT_ID",
    secretKey: "GOOGLE_CLIENT_SECRET",
    console: "https://console.cloud.google.com/apis/credentials",
    consoleLabel: "Google Cloud Console",
  },
  {
    platform: "facebook",
    name: "Facebook",
    idKey: "FACEBOOK_APP_ID",
    secretKey: "FACEBOOK_APP_SECRET",
    console: "https://developers.facebook.com/apps",
    consoleLabel: "Meta for Developers",
  },
  {
    platform: "reddit",
    name: "Reddit",
    idKey: "REDDIT_CLIENT_ID",
    secretKey: "REDDIT_CLIENT_SECRET",
    console: "https://www.reddit.com/prefs/apps",
    consoleLabel: "Reddit apps",
  },
  {
    platform: "x",
    name: "X",
    idKey: "X_CLIENT_ID",
    secretKey: "X_CLIENT_SECRET",
    console: "https://developer.x.com/en/portal/dashboard",
    consoleLabel: "X developer portal",
  },
  {
    platform: "linkedin",
    name: "LinkedIn",
    idKey: "LINKEDIN_CLIENT_ID",
    secretKey: "LINKEDIN_CLIENT_SECRET",
    console: "https://www.linkedin.com/developers/apps",
    consoleLabel: "LinkedIn developers",
  },
  {
    platform: "instagram",
    name: "Instagram",
    idKey: "INSTAGRAM_APP_ID",
    secretKey: "INSTAGRAM_APP_SECRET",
    console: "https://developers.facebook.com/apps",
    consoleLabel: "Meta for Developers",
  },
];

function SourceBadge({ source }: { source: SettingSource }) {
  if (source === "env") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[var(--status-info)]/30 bg-[var(--status-info)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-info)]">
        <LockKey size={10} weight="fill" />
        From environment
      </span>
    );
  }
  if (source === "database") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[var(--status-ok)]/30 bg-[var(--status-ok)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-ok)]">
        <CheckCircle size={10} weight="fill" />
        Saved
      </span>
    );
  }
  return (
    <span className="rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-semibold text-white/35">
      Not set
    </span>
  );
}

function SecretField({
  label,
  settingKey,
  source,
  value,
  onChange,
  placeholder,
  secret = true,
  hint,
}: {
  label: string;
  settingKey: string;
  source: SettingSource;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** Non-secret fields (model slugs) render as plain text. */
  secret?: boolean;
  hint?: string;
}) {
  const locked = source === "env";

  return (
    <label className="block">
      <span className="mb-1 flex flex-wrap items-center gap-2">
        <span className="dash-label">{label}</span>
        <SourceBadge source={source} />
      </span>
      <input
        type={secret ? "password" : "text"}
        autoComplete="off"
        spellCheck={false}
        disabled={locked}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={
          locked
            ? "Set in the environment - edit it there"
            : source === "database"
              ? "Saved. Type to replace, or leave blank to keep."
              : (placeholder ?? "Paste value")
        }
        className="w-full rounded-lg border border-[var(--dash-border-strong)] bg-[var(--dash-tile)] px-3 py-2 font-mono text-xs text-white outline-none transition-colors placeholder:text-white/25 focus:border-white/30 disabled:cursor-not-allowed disabled:opacity-45"
      />
      <span className="mt-1 block font-mono text-[10px] text-white/25">
        {settingKey}
        {hint ? <span className="text-white/40"> · {hint}</span> : null}
      </span>
    </label>
  );
}

export function SettingsView() {
  const [status, setStatus] = useState<Status>({});
  const [values, setValues] = useState<PublicValues>({});
  const [databaseReady, setDatabaseReady] = useState(true);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "warn"; text: string } | null>(
    null
  );

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/settings", { cache: "no-store" });
      const data = await response.json();
      setStatus(data.settings ?? {});
      setValues(data.values ?? {});
      setDatabaseReady(Boolean(data.databaseReady));
    } catch {
      setMessage({ tone: "warn", text: "Could not load settings." });
    }
  }, []);

  useEffect(() => {
    // Mount-time fetch against our own API (an external system), which is
    // what effects are for. The rule is static and cannot see that the state
    // writes happen inside the async callback, not in the effect body.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const save = async () => {
    // Only send fields the user actually typed into. Sending empty strings
    // would DELETE stored secrets, which is not what "I did not touch that
    // field" means.
    const payload = Object.fromEntries(
      Object.entries(draft).filter(([, v]) => v.trim().length > 0)
    );

    if (Object.keys(payload).length === 0) {
      setMessage({ tone: "warn", text: "Nothing to save - no fields were changed." });
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        setMessage({ tone: "warn", text: data.error ?? "Could not save." });
      } else {
        setStatus(data.settings ?? {});
        setValues(data.values ?? {});
        setDraft({});
        setMessage({
          tone: "ok",
          text: `Saved ${Object.keys(payload).length} setting${
            Object.keys(payload).length === 1 ? "" : "s"
          }. Encrypted at rest.`,
        });
      }
    } catch {
      setMessage({ tone: "warn", text: "Could not reach the server." });
    } finally {
      setSaving(false);
    }
  };

  const set = (key: string) => (v: string) =>
    setDraft((prev) => ({ ...prev, [key]: v }));

  return (
    <div className="pb-10">
      <UnifySettingsTabs active="credentials" />
      <PageHeader
        title="Settings"
        description="Encrypted AI credentials and OAuth app keys stored securely with AES-256-GCM."
        action={
          <button
            type="button"
            onClick={save}
            disabled={saving || !databaseReady}
            className="dash-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FloppyDisk size={14} weight="fill" />
            {saving ? "Saving..." : "Save changes"}
          </button>
        }
      />

      {!databaseReady && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[var(--status-warn)]/30 bg-[var(--status-warn)]/[0.08] p-3.5">
          <Warning size={16} weight="fill" className="mt-px shrink-0 text-[var(--status-warn)]" />
          <p className="text-sm text-white/75">
            PostgreSQL storage is not configured, so settings cannot be saved. Set{" "}
            <code className="font-mono text-xs text-white/90">POSTGRES_URL</code>{" "}
            and run <code className="font-mono text-xs text-white/90">npm run db:migrate</code> first.
          </p>
        </div>
      )}

      {message && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="mb-4 rounded-xl border p-3.5"
          style={{
            borderColor:
              message.tone === "ok"
                ? "color-mix(in srgb, var(--status-ok) 30%, transparent)"
                : "color-mix(in srgb, var(--status-warn) 30%, transparent)",
            background:
              message.tone === "ok"
                ? "color-mix(in srgb, var(--status-ok) 8%, transparent)"
                : "color-mix(in srgb, var(--status-warn) 8%, transparent)",
          }}
        >
          <p className="text-sm text-white/80">{message.text}</p>
        </motion.div>
      )}

      <div className="flex flex-col gap-5">
        {/* Unify runs on OpenRouter; it is the primary AI provider. */}
        <section className="dash-card">
          <div className="mb-4 flex items-start gap-3">
            <span className="dash-icon-chip shrink-0" aria-hidden="true">
              <ChatCircleDots size={16} weight="fill" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-semibold text-white">
                  OpenRouter (Unify chat)
                </h2>
                {(status.OPENROUTER_API_KEY ?? "unset") === "unset" ? (
                  <span className="rounded border border-[var(--status-warn)]/30 bg-[var(--status-warn)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-warn)]">
                    Not configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded border border-[var(--status-ok)]/30 bg-[var(--status-ok)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-ok)]">
                    <CheckCircle size={10} weight="fill" />
                    Configured
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--dash-body)]">
                Powers the Unify assistant, including tool calls into your
                connected platforms. Create a key at{" "}
                <a
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white/80 underline underline-offset-2 hover:text-white"
                >
                  openrouter.ai/keys
                </a>
                . The model must support tool calling.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <SecretField
              label="API key"
              settingKey="OPENROUTER_API_KEY"
              source={status.OPENROUTER_API_KEY ?? "unset"}
              value={draft.OPENROUTER_API_KEY ?? ""}
              onChange={set("OPENROUTER_API_KEY")}
              placeholder="sk-or-v1-..."
            />
            <SecretField
              label="Model (optional)"
              settingKey="OPENROUTER_MODEL"
              secret={false}
              source={status.OPENROUTER_MODEL ?? "unset"}
              value={draft.OPENROUTER_MODEL ?? ""}
              onChange={set("OPENROUTER_MODEL")}
              placeholder={DEFAULT_OPENROUTER_MODEL}
              hint={`Using ${values.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL}${
                (status.OPENROUTER_MODEL ?? "unset") === "unset" ? " (default)" : ""
              }`}
            />
          </div>
        </section>

        {/* Gemini: per-platform recommendations on the Trends page. */}
        <section className="dash-card">
          <div className="mb-4 flex items-start gap-3">
            <span className="dash-icon-chip shrink-0" aria-hidden="true">
              <Sparkle size={16} weight="fill" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-white">
                Gemini AI
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--dash-body)]">
                Powers the per-platform posting recommendations on the Trends
                page. Get a key at{" "}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white/80 underline underline-offset-2 hover:text-white"
                >
                  Google AI Studio
                </a>
                . Free tier is enough for this.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <SecretField
              label="API key"
              settingKey="GEMINI_API_KEY"
              source={status.GEMINI_API_KEY ?? "unset"}
              value={draft.GEMINI_API_KEY ?? ""}
              onChange={set("GEMINI_API_KEY")}
              placeholder="AIza..."
            />
            <SecretField
              label="Model (optional)"
              settingKey="GEMINI_MODEL"
              secret={false}
              source={status.GEMINI_MODEL ?? "unset"}
              value={draft.GEMINI_MODEL ?? ""}
              onChange={set("GEMINI_MODEL")}
              placeholder="gemini-2.5-flash"
            />
          </div>
        </section>

        {PLATFORM_FIELDS.map((field) => (
          <section key={field.platform} className="dash-card">
            <div className="mb-4 flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.04]">
                <PlatformLogo platform={field.platform} size={17} />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-white">
                  {field.name}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--dash-body)]">
                  Create the app at{" "}
                  <a
                    href={field.console}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-white/80 underline underline-offset-2 hover:text-white"
                  >
                    {field.consoleLabel}
                  </a>
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <SecretField
                label="Client ID"
                settingKey={field.idKey}
                source={status[field.idKey] ?? "unset"}
                value={draft[field.idKey] ?? ""}
                onChange={set(field.idKey)}
              />
              <SecretField
                label="Client secret"
                settingKey={field.secretKey}
                source={status[field.secretKey] ?? "unset"}
                value={draft[field.secretKey] ?? ""}
                onChange={set(field.secretKey)}
              />
            </div>
          </section>
        ))}
      </div>

      <p className="mt-5 text-[11px] leading-relaxed text-white/30">
        Values set as environment variables take priority and cannot be edited
        here - change them where they are defined. Everything saved on this page
        is encrypted with the key in TOKEN_ENC_KEY_V1, which is never stored in
        the database, so a database dump alone does not expose these values.
      </p>
    </div>
  );
}
