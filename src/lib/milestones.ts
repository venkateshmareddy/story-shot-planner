import { approvalStatus } from "@/lib/approval";
import { bandFor } from "@/lib/engagement";
import { dismissKey } from "@/lib/originality";
import { planSignature, type StorySession } from "@/lib/session";

export const MILESTONES = ["plan", "originality", "retention", "approved", "exported"] as const;
export type MilestoneId = (typeof MILESTONES)[number];

export const MILESTONE_LABELS: Record<MilestoneId, string> = {
  plan: "Plan created",
  originality: "Originality checked",
  retention: "Retention checked",
  approved: "Approved",
  exported: "Exported",
};

/** The last project stage before a plan exists. */
export const EXPORT_STAGE_LABEL = "Export";

export type MilestoneSession = Pick<StorySession, "plan" | "approval" | "originality" | "engagement" | "exportedAt">;

export type MilestoneEntry = {
  id: MilestoneId;
  label: string;
  done: boolean;
  detail: string;
  /** The report was made for an earlier version of the plan. */
  outOfDate: boolean;
};

export type MilestoneProgress = {
  entries: MilestoneEntry[];
  /** The furthest milestone reached, in MILESTONES order; null until a plan exists. */
  latest: MilestoneId | null;
  /** The last project stage's label: the latest milestone, or "Export" before a plan exists. */
  label: string;
};

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

/** e.g. "29 Nov, 14:05". */
export function exportedAtLabel(at: number, timeZone?: string): string {
  return new Date(at).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  });
}

function entry(id: MilestoneId, done: boolean, detail: string, outOfDate = false): MilestoneEntry {
  return { id, label: MILESTONE_LABELS[id], done, detail, outOfDate };
}

function planEntry(session: MilestoneSession): MilestoneEntry {
  const { plan } = session;
  if (!plan) return entry("plan", false, "not created yet");
  const shots = plan.scenes.reduce((total, scene) => total + scene.shots.length, 0);
  return entry("plan", true, `${count(plan.scenes.length, "scene", "scenes")}, ${count(shots, "shot", "shots")}`);
}

function originalityEntry(session: MilestoneSession, signature: string): MilestoneEntry {
  const originality = session.originality;
  if (!originality) return entry("originality", false, "not run yet");
  const dismissed = new Set(originality.dismissed);
  const open = originality.report.findings.filter(
    (finding) => finding.severity !== "low" && !dismissed.has(dismissKey(finding)),
  ).length;
  const detail = open > 0 ? count(open, "possible similarity", "possible similarities") : "no significant similarities";
  return entry("originality", true, detail, originality.report.planSignature !== signature);
}

function retentionEntry(session: MilestoneSession, signature: string): MilestoneEntry {
  const report = session.engagement?.report;
  if (!report) return entry("retention", false, "not run yet");
  const { score } = report.overall;
  const detail = score === null ? "no overall score yet" : `overall ${score} · ${bandFor(score)}`;
  return entry("retention", true, detail, report.planSignature !== signature);
}

function approvalEntry(session: MilestoneSession): MilestoneEntry {
  const status = approvalStatus(session);
  if (status.state === "approved") return entry("approved", true, `revision ${status.revision}`);
  return entry(
    "approved",
    false,
    status.lastApproved === null ? "not approved yet" : `plan changed since revision ${status.lastApproved} was approved`,
  );
}

function exportEntry(session: MilestoneSession, timeZone?: string): MilestoneEntry {
  const at = session.exportedAt;
  return at === undefined ? entry("exported", false, "not exported yet") : entry("exported", true, exportedAtLabel(at, timeZone));
}

export function milestoneProgress(session: MilestoneSession, timeZone?: string): MilestoneProgress {
  const signature = planSignature(session.plan);
  const entries = [
    planEntry(session),
    originalityEntry(session, signature),
    retentionEntry(session, signature),
    approvalEntry(session),
    exportEntry(session, timeZone),
  ];
  const latest = session.plan ? (entries.findLast((item) => item.done)?.id ?? null) : null;
  return { entries, latest, label: latest ? MILESTONE_LABELS[latest] : EXPORT_STAGE_LABEL };
}

/** 0 Story · 1 Questions · 2 Shot plan · 3 the milestone step, once a milestone past "Plan created" is reached. */
export function stageIndexFor(session: Pick<StorySession, "plan" | "source" | "answered">, latest: MilestoneId | null): number {
  if (!session.plan) return session.source || session.answered.length > 0 ? 1 : 0;
  return latest && latest !== "plan" ? 3 : 2;
}
