"use client";

import { enabledFormats, FORMAT_REGISTRY, getFormatProfile } from "@/lib/formats";

export function PreferencesSection() {
  const active = getFormatProfile(enabledFormats()[0]);

  return (
    <section className="settings-section-view" aria-labelledby="preferences-title">
      <header className="settings-section-head">
        <h2 className="studio-title" id="preferences-title">
          Preferences
        </h2>
        <p className="muted">Settings that change how the studio plans and tracks your projects.</p>
      </header>

      <div className="settings-card">
        <h3 className="editor-section-head">Format (Phase 1)</h3>
        <p>
          <strong>{active.label}</strong> — {active.tagline}
        </p>
        <p className="muted">
          Only the short-film format is enabled in this phase. Other formats are defined but not yet available:{" "}
          {Object.values(FORMAT_REGISTRY)
            .filter((profile) => !profile.enabled)
            .map((profile) => profile.label)
            .join(", ")}
          .
        </p>
      </div>

      <div className="settings-card">
        <h3 className="editor-section-head">Models</h3>
        <p className="muted">
          See which AI models answer your requests, test them and choose others under <strong>Models</strong> in this
          menu. API keys stay on the server and are never shown in the browser.
        </p>
      </div>
    </section>
  );
}

export function DataSection({ sessionCount, onClearAll }: { sessionCount: number; onClearAll: () => void }) {
  return (
    <section className="settings-section-view" aria-labelledby="data-title">
      <header className="settings-section-head">
        <h2 className="studio-title" id="data-title">
          Data &amp; privacy
        </h2>
        <p className="muted">Manage the projects stored for this app.</p>
      </header>

      <div className="settings-card">
        <h3 className="editor-section-head">Stored projects</h3>
        <p className="muted">
          You currently have <strong>{sessionCount}</strong> session(s). Deleting them removes their conversations,
          story documents and usage history.
        </p>
        <button
          className="button secondary"
          type="button"
          disabled={sessionCount === 0}
          onClick={() => {
            if (window.confirm(`Delete all ${sessionCount} session(s)? This cannot be undone.`)) {
              onClearAll();
            }
          }}
        >
          Delete all sessions
        </button>
      </div>
    </section>
  );
}
