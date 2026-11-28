import { z } from "zod";
import { checkDialogue } from "@/lib/dialogue-check";
import { planOutput, type ShotPlan } from "@/lib/story-planning";
import { planSignature, type StorySession } from "@/lib/session";

export type PlanApproval = {
  /** 1 for the first approved version, +1 for every later approval. */
  revision: number;
  approvedAt: number;
  /** planSignature() of the approved plan. The plan is Approved only while it still matches. */
  signature: string;
  /** The approved plan itself, so the approved revision stays available after later edits. */
  snapshot: ShotPlan;
  /** Warnings the creator chose to accept instead of fixing. */
  acceptedIssueIds: string[];
};

export const planApprovalSchema = z.object({
  revision: z.number().int().min(1),
  approvedAt: z.number(),
  signature: z.string().min(1).max(80),
  snapshot: planOutput,
  acceptedIssueIds: z.array(z.string().max(120)).max(200),
});

export type ApprovalStatus =
  | { state: "approved"; revision: number; approvedAt: number }
  | { state: "draft"; revision: number; lastApproved: number | null };

export function approvalStatus(session: Pick<StorySession, "plan" | "approval">): ApprovalStatus {
  const { approval, plan } = session;
  if (approval && plan && planSignature(plan) === approval.signature) {
    return { state: "approved", revision: approval.revision, approvedAt: approval.approvedAt };
  }
  return { state: "draft", revision: (approval?.revision ?? 0) + 1, lastApproved: approval?.revision ?? null };
}

export type ReviewIssue = {
  id: string;
  /** A blocker must be fixed. A warning can be fixed or explicitly accepted. */
  severity: "blocker" | "warning";
  text: string;
  sceneId?: string;
  shotId?: string;
  /** Where the issue lives, e.g. "Shot 2.3", for the list. */
  where?: string;
  /** Dialogue that differs from the story: both versions, so the creator can use the story's wording. */
  dialogue?: { speaker: string; lineIndex: number; planLine: string; storyLine?: string };
};

const MAX_ISSUES = 60;

function open(note: string): boolean {
  return /^(assumption|suggestion):/i.test(note.trim());
}

/** Deterministic checks (no model call) that decide what the creator reviews before approving. */
export function findReviewIssues(session: Pick<StorySession, "plan" | "messages" | "source">): ReviewIssue[] {
  const { plan } = session;
  if (!plan) return [{ id: "plan:missing", severity: "blocker", text: "There is no shot plan yet." }];
  const issues: ReviewIssue[] = [];
  if (!plan.scenes.some((scene) => scene.shots.length > 0)) {
    issues.push({ id: "plan:no-shots", severity: "blocker", text: "The plan has no shots." });
  }
  for (const [sceneIndex, scene] of plan.scenes.entries()) {
    const sceneKey = scene.id ?? `s${sceneIndex}`;
    if (scene.shots.length === 0) {
      issues.push({ id: `scene-empty:${sceneKey}`, severity: "warning", text: `“${scene.title}” has no shots.`, sceneId: scene.id, where: `Scene ${sceneIndex + 1}` });
    }
    for (const [shotIndex, shot] of scene.shots.entries()) {
      const key = shot.id ?? `${sceneIndex}.${shotIndex}`;
      const where = `Shot ${sceneIndex + 1}.${shotIndex + 1}`;
      if (!shot.action.trim()) {
        issues.push({ id: `shot-action:${key}`, severity: "warning", text: "No action is described.", sceneId: scene.id, shotId: shot.id, where });
      }
      if (!Number.isFinite(shot.seconds) || shot.seconds <= 0) {
        issues.push({ id: `shot-length:${key}`, severity: "warning", text: "The length is missing or zero.", sceneId: scene.id, shotId: shot.id, where });
      }
    }
  }
  for (const [index, note] of plan.reviewNotes.entries()) {
    if (open(note)) issues.push({ id: `note:${index}:${note.trim().slice(0, 40)}`, severity: "warning", text: note.trim() });
  }
  if (session.source && session.source.kind !== "suggestion") {
    for (const finding of checkDialogue(plan, session.source.text)) {
      if (finding.kind === "missing") {
        issues.push({
          id: `dialogue-missing:${finding.storyLine.slice(0, 60)}`,
          severity: "warning",
          text: `A line from your story isn’t in the plan: “${finding.storyLine}”`,
        });
        continue;
      }
      const scene = plan.scenes[finding.sceneIndex];
      const shot = scene.shots[finding.shotIndex];
      issues.push({
        id: `dialogue-${finding.kind}:${shot.id ?? `${finding.sceneIndex}.${finding.shotIndex}`}:${finding.lineIndex}`,
        severity: "warning",
        text: finding.kind === "differs" ? "This line differs from the story." : "This line is used more often than it appears in the story.",
        sceneId: scene.id,
        shotId: shot.id,
        where: `Shot ${finding.sceneIndex + 1}.${finding.shotIndex + 1}`,
        dialogue: { speaker: finding.speaker, lineIndex: finding.lineIndex, planLine: finding.planLine, storyLine: finding.kind === "differs" ? finding.storyLine : undefined },
      });
    }
  }
  if (session.messages.some((message) => message.status === "pending")) {
    issues.push({ id: "pending-proposal", severity: "warning", text: "A suggested change is still waiting for Apply or Discard." });
  }
  return issues.slice(0, MAX_ISSUES);
}

export type ApproveResult = { ok: true; session: StorySession } | { ok: false; error: string };

/** Approves the current plan as the next revision. Blockers stop it; every warning must be fixed or accepted. */
export function approvePlan(session: StorySession, acceptedIds: readonly string[], now: number = Date.now()): ApproveResult {
  const { plan } = session;
  if (!plan) return { ok: false, error: "There is no shot plan to approve yet." };
  const issues = findReviewIssues(session);
  if (issues.some((issue) => issue.severity === "blocker")) return { ok: false, error: "Fix the issues marked “Must fix” first." };
  const accepted = new Set(acceptedIds);
  if (issues.some((issue) => !accepted.has(issue.id))) return { ok: false, error: "Fix or accept every remaining issue first." };
  const approval: PlanApproval = {
    revision: (session.approval?.revision ?? 0) + 1,
    approvedAt: now,
    signature: planSignature(plan),
    snapshot: structuredClone(plan),
    acceptedIssueIds: issues.map((issue) => issue.id),
  };
  return { ok: true, session: { ...session, approval } };
}
