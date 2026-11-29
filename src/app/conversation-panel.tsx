"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type MouseEvent } from "react";
import { ActionMenu } from "./action-menu";
import { MicButton, RecordingPanel, TranscribingPanel, useVoiceRecorder, VoiceProblem } from "./voice-recorder";
import { type ImageReference, type Recommendation, SPECIALIST_LABELS, type SpecialistId } from "@/lib/agents/types";
import { AUDIO_ACCEPT } from "@/lib/audio";
import { formatReply } from "@/lib/format-reply";
import { type PlanChange, planDiff } from "@/lib/plan-diff";
import { proposalConfirmation } from "@/lib/proposal-copy";
import {
  DISCOVERY_ACTIONS,
  EXPERT_ACTIONS,
  EXPERT_MENU_LABEL,
  FULL_REVIEW_ACTION,
  REPORT_ACTIONS,
  type ReportId,
  reportName,
  reportTitle,
  showReportAction,
} from "@/lib/quick-actions";
import { MAX_ANSWER_CHARACTERS, MAX_CHAT_MESSAGE_CHARACTERS } from "@/lib/story-input";
import type { ChatMessage, StorySession } from "@/lib/session";
import { messageElementId, STAGE_TARGET_IDS } from "@/lib/stage-nav";
import type { ShotPlan } from "@/lib/story-planning";
import {
  composerVoiceStage,
  coversDraft,
  sendButtonState,
  sendClickAction,
  stopTargets,
  voiceNote,
} from "@/lib/voice-ui";

const PRIORITY_LABELS: Record<Recommendation["priority"], string> = { high: "High", medium: "Medium", low: "Low" };
const OPEN_NOTES_LIMIT = 3;
const ATTACH_ACCEPT = `.txt,.pdf,.png,.jpg,.jpeg,.webp,${AUDIO_ACCEPT},text/plain,application/pdf,image/png,image/jpeg,image/webp`;
const ATTACH_LABEL =
  "Attach a story (.txt, .pdf), an audio file (.mp3, .wav, .m4a, .webm) or a reference image (.png, .jpg, .webp)";
const UPLOADING_LABELS = {
  document: "Reading document…",
  image: "Studying your image…",
  audio: "Transcribing your audio file…",
} as const;
const REPORT_ICONS: Record<ReportId, string> = { originality: "◎", engagement: "↗" };

export type UploadingKind = keyof typeof UPLOADING_LABELS;

function specialistLabel(id: SpecialistId): string {
  return SPECIALIST_LABELS[id] ?? id;
}

function groupBySpecialist(recommendations: Recommendation[]): [SpecialistId, Recommendation[]][] {
  const groups = new Map<SpecialistId, Recommendation[]>();
  for (const item of recommendations) groups.set(item.specialist, [...(groups.get(item.specialist) ?? []), item]);
  return [...groups.entries()];
}

function TeamNotes({ message }: { message: ChatMessage }) {
  const recommendations = message.recommendations ?? [];
  const conflicts = message.conflicts ?? [];
  const failed = message.failedSpecialists ?? [];
  if (recommendations.length === 0 && conflicts.length === 0 && failed.length === 0) return null;
  return (
    <div className="chat-team">
      {recommendations.length > 0 && (
        <details className="chat-team-details" open={recommendations.length <= OPEN_NOTES_LIMIT}>
          <summary>Expert suggestions ({recommendations.length})</summary>
          {groupBySpecialist(recommendations).map(([specialist, items]) => (
            <div className="chat-rec-group" key={specialist}>
              <p className="chat-team-head">{specialistLabel(specialist)}</p>
              <ul className="chat-rec-list">
                {items.map((item, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: Recommendations are fixed per reply and may repeat.
                  <li className="chat-rec" key={index}>
                    <div className="chat-rec-meta">
                      <span className="chat-rec-target">{item.target}</span>
                      <span className={`chat-rec-priority chat-rec-priority-${item.priority}`}>
                        {PRIORITY_LABELS[item.priority] ?? item.priority}
                        <span className="sr-only"> priority</span>
                      </span>
                    </div>
                    <p>{item.recommendation}</p>
                    {item.rationale && <p className="muted chat-rec-why">{item.rationale}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      )}
      {conflicts.length > 0 && (
        <div className="chat-team-conflicts">
          <p className="chat-team-head">Where the advice differs</p>
          <ul>
            {conflicts.map((conflict, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: Conflicts are fixed per reply and may repeat.
              <li key={index}>{conflict}</li>
            ))}
          </ul>
        </div>
      )}
      {failed.length > 0 && (
        <p className="muted chat-team-failed">
          Couldn’t reach {failed.map(specialistLabel).join(", ")} this time, so their advice is missing.
        </p>
      )}
    </div>
  );
}

function ReplyText({ text }: { text: string }) {
  const blocks = useMemo(() => formatReply(text), [text]);
  if (blocks.length === 0) return null;
  return (
    <div className="chat-reply">
      {blocks.map((block, index) => {
        if (block.type === "list") {
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: Blocks are derived from fixed reply text.
            <ul className="chat-reply-list" key={index}>
              {block.items.map((item, itemIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: List items are fixed per reply and may repeat.
                <li key={itemIndex}>{item}</li>
              ))}
            </ul>
          );
        }
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: Blocks are derived from fixed reply text.
          <p className={block.type === "label" ? "chat-label" : undefined} key={index}>
            {block.text}
          </p>
        );
      })}
    </div>
  );
}

function ReferenceNotes({ reference }: { reference: ImageReference }) {
  const rows: [string, string][] = [
    ["Composition", reference.composition],
    ["Lighting", reference.lighting],
    ["Camera angle", reference.cameraAngle],
    ["Colour", reference.colour],
    ["Setting", reference.environment],
    ["Mood", reference.mood],
    ["Shot ideas", reference.shotIdeas],
  ];
  const filled = rows.filter(([, value]) => value.trim());
  return (
    <div className="chat-reference">
      <p className="chat-reference-head">Reference image{reference.name ? `: ${reference.name}` : ""}</p>
      {filled.length > 0 && (
        <dl className="chat-reference-list">
          {filled.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

const CHANGE_KIND_LABELS: Record<PlanChange["kind"], string> = { changed: "Changed", added: "Added", removed: "Removed" };

function ChangeValues({ change }: { change: PlanChange }) {
  if (change.kind === "added") return <ins className="diff-after">{change.after || "—"}</ins>;
  if (change.kind === "removed") return <del className="diff-before">{change.before || "—"}</del>;
  return (
    <>
      <del className="diff-before">{change.before || "—"}</del>
      <span className="diff-arrow" aria-hidden="true">
        →
      </span>
      <span className="sr-only"> becomes </span>
      <ins className="diff-after">{change.after || "—"}</ins>
    </>
  );
}

function ProposalDiff({ before, after }: { before: ShotPlan; after: ShotPlan }) {
  const [open, setOpen] = useState(false);
  const diff = useMemo(() => (open ? planDiff(before, after) : null), [open, before, after]);
  return (
    <details className="proposal-diff" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>See what changes</summary>
      {diff &&
        (diff.changes.length === 0 ? (
          <p className="muted proposal-diff-empty">Nothing on your board would change.</p>
        ) : (
          <>
            <ul className="proposal-diff-list">
              {diff.changes.map((change, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: The diff is derived from two fixed plans.
                <li className={`diff-item diff-${change.kind}`} key={index}>
                  <p className="diff-head">
                    <span className="diff-where">{change.where}</span>
                    <span className="diff-what">
                      {change.kind === "changed" ? change.what : `${CHANGE_KIND_LABELS[change.kind]} ${change.what.toLowerCase()}`}
                    </span>
                  </p>
                  <p className="diff-values">
                    <ChangeValues change={change} />
                  </p>
                </li>
              ))}
            </ul>
            {diff.hidden > 0 && <p className="muted proposal-diff-more">+{diff.hidden} more</p>}
          </>
        ))}
    </details>
  );
}

function latestAgentMessage(messages: ChatMessage[]): ChatMessage | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === "agent") return messages[index];
  }
  return undefined;
}

function AnswerOptions({
  options,
  disabled,
  onPick,
}: {
  options: string[];
  disabled: boolean;
  onPick: (option: string) => void;
}) {
  return (
    <fieldset className="answer-options">
      <legend className="sr-only">Suggested answers — pick one or type your own</legend>
      {options.map((option) => (
        <button key={option} className="quick-action answer-option" type="button" disabled={disabled} onClick={() => onPick(option)}>
          {option}
        </button>
      ))}
    </fieldset>
  );
}

function UserBubble({
  message,
  canEdit,
  busy,
  edited,
  onSave,
  onReuse,
}: {
  message: ChatMessage;
  canEdit: boolean;
  busy: boolean;
  edited: boolean;
  onSave: (text: string) => boolean;
  /** For a chat request: put its text back in the message box to change and send again. */
  onReuse?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const fieldId = `answer-edit-${message.id}`;
  const open = editing && canEdit;

  useEffect(() => {
    if (open) fieldRef.current?.focus();
    else if (wasEditing.current) editButtonRef.current?.focus();
    wasEditing.current = open;
  }, [open]);

  const trimmed = draft.trim();
  const saveDisabled = busy || !trimmed || trimmed === message.text.trim();

  function save() {
    if (saveDisabled) return;
    if (onSave(draft)) setEditing(false);
  }

  function onEditKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setEditing(false);
    }
  }

  if (open) {
    return (
      <div className="chat-bubble chat-user chat-user-editing" id={messageElementId(message.id)} tabIndex={-1}>
        <label className="chat-edit-label" htmlFor={fieldId}>
          Edit your answer
        </label>
        <textarea
          id={fieldId}
          ref={fieldRef}
          rows={3}
          value={draft}
          maxLength={MAX_ANSWER_CHARACTERS}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onEditKeyDown}
        />
        <div className="chat-edit-actions">
          <button className="button secondary" type="button" onClick={() => setEditing(false)}>
            Cancel
          </button>
          <button className="button" type="button" disabled={saveDisabled} onClick={save}>
            Save
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="chat-bubble chat-user" id={messageElementId(message.id)} tabIndex={-1}>
      <p>{message.text}</p>
      {edited && (
        <div className="chat-user-meta">
          <span className="chat-edited">edited</span>
        </div>
      )}
      {(canEdit || onReuse) && !busy && (
        <button
          ref={editButtonRef}
          className="chat-edit-btn"
          type="button"
          aria-label={canEdit ? "Edit this answer" : "Edit and send again"}
          title={canEdit ? "Edit this answer" : "Edit and send again"}
          onClick={() => {
            if (!canEdit) {
              onReuse?.();
              return;
            }
            setDraft(message.text);
            setEditing(true);
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        </button>
      )}
    </div>
  );
}

export function ConversationPanel({
  session,
  busy,
  error,
  input,
  transcribing,
  voiceError,
  micError,
  voiceAdded,
  canGeneratePlan,
  estimateNote,
  uploading,
  busyText,
  stopNotice,
  openReport,
  onOpenReport,
  onInput,
  onSend,
  onStop,
  onStopUpload,
  onQuickAction,
  onDiscoveryAction,
  onAnswerOption,
  onGeneratePlan,
  onAccept,
  onReject,
  onEditAnswer,
  onVoice,
  onVoiceActive,
  onClearMicError,
  onUpload,
  onRetry,
}: {
  session: StorySession;
  busy: boolean;
  error: string;
  input: string;
  transcribing: boolean;
  voiceError: string;
  micError: string;
  /** Bumps each time a voice transcript lands in the box; 0 once the filmmaker edits or sends. */
  voiceAdded: number;
  canGeneratePlan: boolean;
  /** Estimated token cost of creating the plan. */
  estimateNote?: string;
  uploading: UploadingKind | null;
  busyText?: string;
  stopNotice: string;
  /** An open report covers this panel; it stays mounted so the chat keeps its state. */
  openReport: ReportId | null;
  onOpenReport: (id: ReportId) => void;
  onInput: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onStopUpload: () => void;
  onQuickAction: (message: string) => void;
  onDiscoveryAction: (label: string) => void;
  onAnswerOption: (option: string) => void;
  onGeneratePlan: () => void;
  onAccept: (message: ChatMessage) => void;
  onReject: (id: string) => void;
  onEditAnswer: (messageId: string, text: string) => boolean;
  onVoice: (file: File) => void;
  onVoiceActive: (active: boolean) => void;
  onClearMicError: () => void;
  onUpload: (file: File) => void;
  onRetry: () => void;
}) {
  const logEnd = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const reportChipRefs = useRef<Partial<Record<ReportId, HTMLButtonElement | null>>>({});
  const wasReportOpen = useRef(openReport);
  const [editedIds, setEditedIds] = useState<ReadonlySet<string>>(() => new Set());
  const refocusField = useRef(false);
  const recorder = useVoiceRecorder({ busy, onRecording: onVoice, onActiveChange: onVoiceActive });
  const voiceProblem = recorder.error || micError;
  const voiceStage = composerVoiceStage({ recorder: recorder.phase, transcribing, error: voiceProblem, voiceAdded });
  const covered = coversDraft(voiceStage);
  const note = voiceNote({ stage: voiceStage, elapsed: recorder.elapsed, note: recorder.note });
  const sendState = sendButtonState({
    busy,
    uploading: uploading !== null,
    transcribing,
    recording: recorder.phase !== "idle",
    hasText: Boolean(input.trim()),
  });

  useEffect(() => {
    const closed = wasReportOpen.current;
    if (closed && !openReport) {
      const chip = reportChipRefs.current[closed];
      if (chip && !chip.disabled) chip.focus();
      else inputRef.current?.focus();
    }
    wasReportOpen.current = openReport;
  }, [openReport]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to the newest message when the log grows or a reply is pending.
  useEffect(() => {
    logEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [session.messages.length, busy]);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSend();
    }
  }

  useEffect(() => {
    if (covered || !refocusField.current) return;
    refocusField.current = false;
    inputRef.current?.focus();
  }, [covered]);

  function stopRunning() {
    const targets = stopTargets({ busy, uploading: uploading !== null, transcribing });
    if (targets.request) onStop();
    if (targets.uploads) onStopUpload();
    if (covered) refocusField.current = true;
    else inputRef.current?.focus();
  }

  function onSendClick(event: MouseEvent<HTMLButtonElement>) {
    const action = sendClickAction(sendState.mode, event.detail);
    if (action === "send") onSend();
    else if (action === "stop") stopRunning();
  }

  function retryRecording() {
    onClearMicError();
    recorder.start();
  }

  function dismissVoiceProblem() {
    onClearMicError();
    recorder.clearError();
  }

  function onPickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) onUpload(file);
  }

  const showEmptyRetry = session.messages.length === 0 && !busy;
  const discovery = session.phase === "discovery";
  const latestAgent = latestAgentMessage(session.messages);
  const optionsMessageId =
    discovery && session.pendingQuestion && !busy && latestAgent?.options?.length ? latestAgent.id : null;
  const reportActions = REPORT_ACTIONS.filter((action) => showReportAction(action.id, session));

  function reuseMessage(text: string) {
    const next = input.trim() ? `${input.trimEnd()}\n${text}` : text;
    onInput(next);
    requestAnimationFrame(() => {
      const field = inputRef.current;
      if (!field) return;
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    });
  }

  function saveAnswer(messageId: string, text: string): boolean {
    const saved = onEditAnswer(messageId, text);
    if (saved) setEditedIds((previous) => new Set(previous).add(messageId));
    return saved;
  }

  return (
    <section className="conversation-panel panel" aria-label="AI conversation" hidden={openReport !== null}>
      <div className="studio-chat-head">
        <div className="studio-chat-head-main">
          <h3>Creative director</h3>
          <p className="muted">
            {session.phase === "discovery"
              ? "Answer one question at a time. Your story builds up on the right as you go."
              : "Ask for any change in your own words. Nothing changes until you press Apply."}
          </p>
        </div>
        {discovery && canGeneratePlan && (
          <span className="tip">
            <button
              className="button generate-btn"
              type="button"
              disabled={busy}
              aria-label="Create shot plan"
              aria-describedby="generate-tip"
              onClick={onGeneratePlan}
            >
              Create shot plan
            </button>
            <span className="tip-text" role="tooltip" id="generate-tip">
              Turns your answers so far into a shot-by-shot plan. You can keep answering instead — nothing is locked in.
            </span>
          </span>
        )}
      </div>

 {discovery && canGeneratePlan && estimateNote && (
        <p className="muted estimate-note">{estimateNote}</p>
      )}

      <div
        className="chat-log"
        id={STAGE_TARGET_IDS.chat}
        tabIndex={-1}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Conversation"
      >
        {session.messages.length === 0 ? (
          showEmptyRetry ? (
            <div className="chat-empty">
              {!stopNotice && <p className="muted">The creative director couldn’t open the conversation.</p>}
              <button className="button secondary" type="button" onClick={onRetry}>
                Start the conversation
              </button>
            </div>
          ) : (
            <p className="muted chat-empty">Starting the conversation…</p>
          )
        ) : (
          session.messages.map((message) =>
            message.role === "user" ? (
              <UserBubble
                key={message.id}
                message={message}
                canEdit={message.answerIndex !== undefined}
                busy={busy}
                edited={editedIds.has(message.id)}
                onSave={(text) => saveAnswer(message.id, text)}
                onReuse={discovery || message.answerIndex !== undefined ? undefined : () => reuseMessage(message.text)}
              />
            ) : (
              <div className="chat-bubble chat-agent" key={message.id} id={messageElementId(message.id)} tabIndex={-1}>
                {message.specialists && message.specialists.length > 0 && (
                  <p className="chat-consulted">Advice from: {message.specialists.map(specialistLabel).join(" · ")}</p>
                )}
                <ReplyText text={message.text} />
                {message.suggestion && <p className="muted chat-suggestion">{message.suggestion}</p>}
                {message.id === optionsMessageId && message.options && (
                  <AnswerOptions
                    options={message.options}
                    disabled={transcribing || uploading !== null}
                    onPick={onAnswerOption}
                  />
                )}
                {message.reference && <ReferenceNotes reference={message.reference} />}
                <TeamNotes message={message} />
                {message.changeSummary && message.changeSummary.length > 0 && (
                  <ul className="chat-changes">
                    {message.changeSummary.map((change, index) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: Change bullets are fixed per proposal and may repeat.
                      <li key={index}>{change}</li>
                    ))}
                  </ul>
                )}
                {message.status === "pending" ? (
                  <>
                    {message.proposedPlan && session.plan && (
                      <ProposalDiff before={session.plan} after={message.proposedPlan} />
                    )}
                    <p className="chat-confirm" id={`confirm-${message.id}`}>
                      {proposalConfirmation(message.changeSummary)}
                    </p>
                    <div className="chat-proposal-actions">
                      <button
                        className="button"
                        type="button"
                        aria-describedby={`confirm-${message.id}`}
                        onClick={() => onAccept(message)}
                      >
                        Apply to story
                      </button>
                      <button className="button secondary" type="button" onClick={() => onReject(message.id)}>
                        Discard
                      </button>
                    </div>
                  </>
                ) : message.status ? (
                  <p className={`chat-status chat-status-${message.status}`}>
                    {message.status === "accepted" ? "Added to your story" : "Discarded"}
                  </p>
                ) : null}
              </div>
            ),
          )
        )}
        {busy && (
          <p className="muted chat-busy" role="status">
            {busyText ?? (discovery ? "The creative director is thinking…" : "Working on your request…")}
          </p>
        )}
        <div ref={logEnd} />
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="muted chat-stopped" role="status">
        {error ? "" : stopNotice}
      </p>

      <div className="chat-compose">
        {discovery && (
          <fieldset className="quick-actions">
            <legend className="sr-only">Quick replies</legend>
            {DISCOVERY_ACTIONS.map((action) => (
              <button
                key={action.label}
                className="quick-action"
                type="button"
                disabled={
                  busy || transcribing || uploading !== null || (action.command !== "stop" && !session.pendingQuestion)
                }
                onClick={() => onDiscoveryAction(action.label)}
              >
                {action.label}
              </button>
            ))}
          </fieldset>
        )}
        {!discovery && (
          <details className="review-tools">
            <summary>Review tools</summary>
            <ul className="muted review-tools-help">
              <li><strong>Full review</strong>: a check of the whole plan for gaps and weak spots.</li>
              <li><strong>Ask an expert</strong>: advice on one craft area, like camera or sound.</li>
              <li><strong>Originality</strong>: compares your plan with existing films and shows.</li>
              <li><strong>Engagement</strong>: an AI estimate of where attention may dip. It isn’t real audience data.</li>
            </ul>
          <fieldset className="quick-actions quick-actions-refine">
            <legend className="sr-only">Ask a film expert</legend>
            <div className="refine-actions">
              <div className="refine-actions-group">
                <button
                  className="quick-action refine-action"
                  type="button"
                  title={FULL_REVIEW_ACTION.message}
                  disabled={busy || transcribing || uploading !== null}
                  onClick={() => onQuickAction(FULL_REVIEW_ACTION.message)}
                >
                  <span className="quick-action-icon" aria-hidden="true">
                    ✦
                  </span>
                  {FULL_REVIEW_ACTION.label}
                </button>
                <ActionMenu
                  label={EXPERT_MENU_LABEL}
                  items={EXPERT_ACTIONS}
                  disabled={busy || transcribing || uploading !== null}
                  onSelect={(action) => onQuickAction(action.message)}
                />
              </div>
              {reportActions.length > 0 && (
                <div className="refine-actions-group refine-actions-reports">
                  {reportActions.map((action) => (
                    <button
                      key={action.id}
                      ref={(element) => {
                        reportChipRefs.current[action.id] = element;
                      }}
                      className={`quick-action refine-action quick-action-${action.id}`}
                      type="button"
                      aria-label={reportName(action)}
                      aria-describedby={`report-tip-${action.id}`}
                      title={reportTitle(action)}
                      onClick={() => onOpenReport(action.id)}
                    >
                      <span className="quick-action-icon" aria-hidden="true">
                        {REPORT_ICONS[action.id]}
                      </span>
                      {action.shortLabel}
                      <span id={`report-tip-${action.id}`} hidden>
                        {action.tooltip}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </fieldset>
          </details>
        )}
        <label className="sr-only" htmlFor="conversation-input">
          Message the creative director
        </label>
        <div className={covered ? "composer-field is-covered" : "composer-field"}>
          <textarea
            id="conversation-input"
            ref={inputRef}
            rows={3}
            value={input}
            maxLength={discovery ? MAX_ANSWER_CHARACTERS : MAX_CHAT_MESSAGE_CHARACTERS}
            placeholder={session.phase === "discovery" ? "Type your answer…" : "Describe the change you want…"}
            onChange={(event) => onInput(event.target.value)}
            onKeyDown={onKeyDown}
          />
          {voiceStage === "done" && <span key={voiceAdded} className="composer-flash" aria-hidden="true" />}
          {voiceStage === "recording" && <RecordingPanel recorder={recorder} />}
          {voiceStage === "transcribing" && <TranscribingPanel />}
        </div>
        {voiceStage === "error" && (
          <VoiceProblem message={voiceProblem} busy={busy} onRetry={retryRecording} onDismiss={dismissVoiceProblem} />
        )}
        <p className={covered || voiceStage === "done" ? "muted composer-note is-reserved" : "muted composer-note"} role="status">
          {note.text &&
            (note.srOnly ? (
              <span className="sr-only">{note.text}</span>
            ) : (
              <>
                {voiceStage === "done" && (
                  <span className="composer-note-check" aria-hidden="true">
                    ✓{" "}
                  </span>
                )}
                {note.text}
              </>
            ))}
        </p>
        <div className="chat-compose-actions">
          <div className="composer-tools">
            <input
              ref={fileRef}
              className="sr-only"
              type="file"
              accept={ATTACH_ACCEPT}
              onChange={onPickFile}
            />
            <button
              className="icon-btn"
              type="button"
              aria-label={ATTACH_LABEL}
              title={ATTACH_LABEL}
              disabled={busy || transcribing || uploading !== null || recorder.phase !== "idle"}
              onClick={() => fileRef.current?.click()}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21.44 11.05 12.25 20.24a5 5 0 0 1-7.07-7.07l9.19-9.19a3 3 0 0 1 4.24 4.24l-9.2 9.19a1 1 0 0 1-1.41-1.41l8.49-8.49" />
              </svg>
            </button>
            <MicButton recorder={recorder} busy={busy} />
          </div>
          <button
            className="button composer-send"
            type="button"
            aria-label={sendState.mode === "stop" ? sendState.ariaLabel : undefined}
            disabled={sendState.disabled}
            onClick={onSendClick}
          >
            {sendState.label}
          </button>
        </div>
        {uploading && (
          <div className="stop-row">
            <p className="muted" role="status">
              {UPLOADING_LABELS[uploading]}
            </p>
          </div>
        )}
        {voiceError && (
          <p className="error" role="alert">
            {voiceError}
          </p>
        )}
      </div>
    </section>
  );
}
