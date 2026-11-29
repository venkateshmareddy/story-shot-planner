"use client";

import { type ChangeEvent, type FormEvent, type ReactNode, type RefObject, useId, useRef, useState } from "react";
import { MAX_SOURCE_CHARACTERS, type SourceKind } from "@/lib/source-text";
import { importDocument } from "@/lib/studio-agent";
import { formatTokens } from "@/lib/spend";
import { MAX_UPLOAD_MB } from "@/lib/story-input";
import { documentExtensionOf } from "@/lib/upload";

export type StartStory = { text: string; name: string; kind: SourceKind; pages?: number };

type Step = { kind: "choose" } | { kind: "paste" } | { kind: "check"; name: string; sourceKind: SourceKind; pages?: number };

type Props = {
  exploreRef: RefObject<HTMLButtonElement | null>;
  onUseStory: (story: StartStory) => void;
  onVoice: () => void;
  onExplore: () => void;
};

const STAGES = ["Story", "Questions", "Shot plan", "Export"] as const;

export type StageBarProps = {
  current: number;
  /** Stages the creator can jump back to. Others render as plain text. */
  reachable?: readonly number[];
  onSelect?: (index: number) => void;
  /** Replaces the last step's label; `render` wraps the step's dot and label, e.g. in a menu trigger. */
  lastStep?: { label: string; render?: (content: ReactNode) => ReactNode };
  /** Wraps a reachable step's dot and label, e.g. in a jump list (Questions, Shot plan). */
  stepMenus?: Partial<Record<number, (content: ReactNode) => ReactNode>>;
};

export function StageBar({ current, reachable = [], onSelect, lastStep, stepMenus }: StageBarProps) {
  return (
    <ol className="stage-bar" aria-label="Project stages">
      {STAGES.map((stage, index) => {
        const last = index === STAGES.length - 1;
        const jump = onSelect && reachable.includes(index);
        const render = last ? lastStep?.render : jump ? stepMenus?.[index] : undefined;
        const content = (
          <>
            <span className="stage-dot" aria-hidden="true">{index < current ? "✓" : index + 1}</span>
            {last && lastStep ? lastStep.label : stage}
          </>
        );
        return (
          <li
            key={stage}
            className="stage-item"
            aria-current={index === current ? "step" : undefined}
            data-done={index < current}
            data-later={index > current}
          >
            {render ? (
              render(content)
            ) : jump ? (
              <button type="button" className="stage-link" onClick={() => onSelect(index)}>{content}</button>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function StartScreen({ exploreRef, onUseStory, onVoice, onExplore }: Props) {
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const draftId = useId();

  async function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const extension = documentExtensionOf(file.name);
    if (!extension) {
      setError("Import a .txt or .pdf file. For audio, use “Record a voice note” inside a project.");
      return;
    }
    setError("");
    setReading(true);
    const result = await importDocument(file);
    setReading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(result.text);
    setStep({ kind: "check", name: file.name, sourceKind: extension, pages: result.pages });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (text.length > MAX_SOURCE_CHARACTERS) {
      setError(`That story is longer than ${MAX_SOURCE_CHARACTERS.toLocaleString("en")} characters. Shorten it or import part of it.`);
      return;
    }
    const base = step.kind === "check" ? { name: step.name, kind: step.sourceKind, pages: step.pages } : { name: "Your idea", kind: "txt" as const };
    onUseStory({ text, ...base });
  }

  function back() {
    setStep({ kind: "choose" });
    setDraft("");
    setError("");
  }

  if (step.kind !== "choose") {
    const checking = step.kind === "check";
    return (
      <section className="start-screen" aria-labelledby="start-heading">
        <StageBar current={0} />
        <h2 className="start-title" id="start-heading">{checking ? "Check your story" : "Paste an idea"}</h2>
        <p className="muted">
          {checking
            ? "Here’s the text we found in your file. Make any corrections before you continue."
            : "A single line is enough, or paste a whole story. You can edit it before we start."}
        </p>
        <form className="start-form" onSubmit={submit}>
          <label className="sr-only" htmlFor={draftId}>Your story</label>
          <textarea
            id={draftId}
            className="editor-input start-textarea"
            value={draft}
            rows={checking ? 14 : 7}
            placeholder="A lighthouse keeper discovers that the light is keeping something in…"
            onChange={(event) => setDraft(event.target.value)}
          />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="start-actions">
            <button className="button" type="submit" disabled={!draft.trim()}>Use this story</button>
            <button className="button secondary" type="button" onClick={back}>Back</button>
          </div>
        </form>
        <p className="muted start-hint">
          We’ll suggest a title from your story. You can rename it any time. Creating the project is free. Reading your story to ask the first question uses about{" "}
          {formatTokens(Math.ceil(Math.min(draft.length, 24_000) / 4) + 3_600)} tokens.
        </p>
      </section>
    );
  }

  return (
    <section className="start-screen" aria-labelledby="start-heading">
      <StageBar current={0} />
      <h2 className="start-title" id="start-heading">Bring your story. We’ll plan every shot.</h2>
      <p className="muted">Start with an idea or a finished story. No title needed yet.</p>
      <div className="start-primary">
        <button className="start-card" type="button" onClick={() => { setError(""); setStep({ kind: "paste" }); }}>
          <span className="start-card-title">Paste an idea</span>
          <span className="start-card-text">Type or paste a line, a premise or a full story.</span>
        </button>
        <button className="start-card" type="button" disabled={reading} onClick={() => fileRef.current?.click()}>
          <span className="start-card-title">{reading ? "Reading your file…" : "Import a story"}</span>
          <span className="start-card-text">A .txt (up to {MAX_UPLOAD_MB.txt} MB) or a .pdf with selectable text.</span>
        </button>
        <input ref={fileRef} className="sr-only" type="file" accept=".txt,.pdf,text/plain,application/pdf" tabIndex={-1} aria-label="Import a story file" onChange={pickFile} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="start-secondary">
        <button className="button secondary" type="button" onClick={onVoice}>Record a voice note</button>
        <button ref={exploreRef} className="button secondary" type="button" onClick={onExplore}>Help me find an idea</button>
      </div>
    </section>
  );
}
