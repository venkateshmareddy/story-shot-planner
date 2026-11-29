"use client";

import { useId, useState } from "react";
import { parseShotSeconds, SHOT_SECONDS_HINT, sanitizeSecondsInput } from "@/lib/shot-seconds";
import { useReportInvalidField } from "@/lib/use-invalid-fields";

export function Field({
  label,
  value,
  multiline,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="editor-field">
      <label className="editor-field-label" htmlFor={id}>
        {label}
      </label>
      {multiline ? (
        <textarea id={id} className="editor-input" rows={2} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input id={id} className="editor-input" type="text" value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
      )}
    </div>
  );
}

/** Shot length: digits and one decimal point only, 1–600 s; an invalid entry reverts to the last valid length on blur. */
export function SecondsField({
  label,
  name,
  value,
  onChange,
}: {
  label: string;
  /** Shown when the empty length blocks a download, e.g. "S01_SH08". */
  name: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const hintId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? String(value);
  const invalid = draft !== null && parseShotSeconds(draft) === null;
  useReportInvalidField(id, name, invalid);
  return (
    <div className="editor-field">
      <label className="editor-field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="editor-input"
        type="text"
        inputMode="decimal"
        value={text}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? hintId : undefined}
        onChange={(event) => {
          const next = sanitizeSecondsInput(event.target.value);
          setDraft(next);
          const seconds = parseShotSeconds(next);
          if (seconds !== null && seconds !== value) onChange(seconds);
        }}
        onBlur={() => setDraft((current) => (current !== null && parseShotSeconds(current) === null ? current : null))}
      />
      {invalid && (
        <p className="editor-field-hint" id={hintId} role="alert">
          {SHOT_SECONDS_HINT}
        </p>
      )}
    </div>
  );
}
