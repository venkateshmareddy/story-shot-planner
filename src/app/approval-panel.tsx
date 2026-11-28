"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ApprovalStatus, ReviewIssue } from "@/lib/approval";

export function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  const approved = status.state === "approved";
  return (
    <span className={`approval-badge ${approved ? "approved" : "draft"}`}>
      {approved ? `Approved · revision ${status.revision}` : `Draft · revision ${status.revision}`}
    </span>
  );
}

export function DialogueCompare({ issue, onUseStory }: { issue: ReviewIssue; onUseStory?: () => void }) {
  const { dialogue } = issue;
  if (!dialogue) return null;
  return (
    <div className="dialogue-compare">
      <p><span className="dialogue-tag">In the plan</span> <strong>{dialogue.speaker}</strong> “{dialogue.planLine}”</p>
      {dialogue.storyLine ? (
        <p><span className="dialogue-tag">In your story</span> “{dialogue.storyLine}”</p>
      ) : (
        <p className="muted">No close match in your story. Check this line, or keep it if you wrote it on purpose.</p>
      )}
      {dialogue.storyLine && onUseStory && (
        <button type="button" className="button secondary" onClick={onUseStory}>Use story wording</button>
      )}
    </div>
  );
}

type DialogProps = {
  issues: ReviewIssue[];
  status: ApprovalStatus;
  onApprove: (acceptedIds: string[]) => string;
  onShowIssue: (issue: ReviewIssue) => void;
  onUseStoryWording: (issue: ReviewIssue) => void;
  onClose: () => void;
};

export function ApprovalDialog({ issues, status, onApprove, onShowIssue, onUseStoryWording, onClose }: DialogProps) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const blockers = issues.filter((issue) => issue.severity === "blocker");
  const warnings = issues.filter((issue) => issue.severity === "warning");
  const ready = confirmed && blockers.length === 0 && warnings.every((issue) => accepted.has(issue.id));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
  }, []);

  function close() {
    if (dialogRef.current?.open) dialogRef.current.close();
    if (returnTo.current?.isConnected) returnTo.current.focus();
    onClose();
  }

  function toggle(issueId: string) {
    setAccepted((current) => {
      const next = new Set(current);
      if (next.has(issueId)) next.delete(issueId);
      else next.add(issueId);
      return next;
    });
  }

  function approve() {
    const message = onApprove([...accepted]);
    if (message) {
      setError(message);
      return;
    }
    close();
  }

  function show(issue: ReviewIssue) {
    close();
    onShowIssue(issue);
  }

  return (
    <dialog ref={dialogRef} className="report-confirm approval-dialog" aria-labelledby={`${id}-title`} onClose={close}>
      <div className="report-confirm-body">
        <h2 className="report-confirm-title" id={`${id}-title`}>
          Review &amp; approve revision {status.revision}
        </h2>
        <p className="report-confirm-text">
          {status.state === "approved"
            ? "This revision is approved. Any later edit starts a new draft."
            : "Approving saves this version as the one you export. Later edits start a new draft."}
        </p>
        {issues.length === 0 ? (
          <p className="approval-clear">No open issues. This plan is ready to approve.</p>
        ) : (
          <ul className="approval-issues">
            {issues.map((issue) => (
              <li key={issue.id} className="approval-issue" data-severity={issue.severity}>
                <div className="approval-issue-text">
                  <strong>{issue.severity === "blocker" ? "Must fix" : "Check"}</strong>
                  {issue.where && <span className="approval-where"> · {issue.where}</span>}
                  <p>{issue.text}</p>
                  <DialogueCompare issue={issue} onUseStory={() => onUseStoryWording(issue)} />
                </div>
                <div className="approval-issue-actions">
                  {(issue.shotId || issue.sceneId) && (
                    <button type="button" className="button secondary" onClick={() => show(issue)}>
                      Fix it
                    </button>
                  )}
                  {issue.severity === "warning" && (
                    <label className="orig-check">
                      <input type="checkbox" checked={accepted.has(issue.id)} onChange={() => toggle(issue.id)} />
                      Accept as is
                    </label>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {status.state !== "approved" && (
          <label className="orig-check approval-confirm">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            I’ve reviewed this version and it’s ready to share.
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="report-confirm-actions">
          {warnings.length > 1 && (
            <button type="button" className="button secondary" onClick={() => setAccepted(new Set(warnings.map((issue) => issue.id)))}>
              Accept all
            </button>
          )}
          <button type="button" className="button secondary" onClick={close}>Close</button>
          <button type="button" className="button" disabled={!ready || status.state === "approved"} onClick={approve}>
            Approve plan
          </button>
        </div>
      </div>
    </dialog>
  );
}
