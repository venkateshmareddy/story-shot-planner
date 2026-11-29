import assert from "node:assert/strict";
import test from "node:test";
import { approvePlan } from "../src/lib/approval";
import type { SessionEngagement } from "../src/lib/engagement";
import {
  EXPORT_STAGE_LABEL,
  exportedAtLabel,
  MILESTONE_LABELS,
  MILESTONES,
  milestoneProgress,
  stageIndexFor,
} from "../src/lib/milestones";
import { dismissKey, type OriginalityFinding, type SessionOriginality } from "../src/lib/originality";
import { ensurePlanIds } from "../src/lib/plan-ids";
import {
  createSession,
  parseSessions,
  planSignature,
  SESSIONS_STORAGE_VERSION,
  serializeSessions,
  type StorySession,
} from "../src/lib/session";
import type { ShotPlan } from "../src/lib/story-planning";

const AT = Date.UTC(2026, 10, 29, 14, 5);

const shot = (action: string) => ({
  seconds: 4, framing: "Wide", camera: "Static", characters: [], location: "Hill", action, dialogue: [], emotion: "calm", sound: "wind",
});

function planned(): StorySession {
  const plan: ShotPlan = ensurePlanIds({
    title: "T", logline: "L", intent: "I", characters: [], locations: [],
    scenes: [
      { title: "One", shots: [shot("Boy runs"), shot("Boy stops")] },
      { title: "Two", shots: [shot("Girl waves")] },
    ],
    reviewNotes: [],
  });
  return { ...createSession("T"), phase: "refining", plan };
}

function finding(id: string, severity: OriginalityFinding["severity"]): OriginalityFinding {
  return { id, dimension: "plot", kind: "similar_combination", severity, title: `Finding ${id}` } as OriginalityFinding;
}

function withOriginality(session: StorySession, findings: OriginalityFinding[], dismissed: string[] = [], signature = planSignature(session.plan)): StorySession {
  const originality = { report: { findings, planSignature: signature }, dismissed } as unknown as SessionOriginality;
  return { ...session, originality };
}

function withEngagement(session: StorySession, score: number | null, signature = planSignature(session.plan)): StorySession {
  const engagement = { report: { overall: { score, summary: "" }, planSignature: signature } } as unknown as SessionEngagement;
  return { ...session, engagement };
}

function approved(session: StorySession): StorySession {
  const result = approvePlan(session, [], AT);
  assert.ok(result.ok);
  return result.session;
}

function detail(session: StorySession, id: string) {
  const entry = milestoneProgress(session, "UTC").entries.find((item) => item.id === id);
  assert.ok(entry);
  return entry;
}

test("milestones run in the agreed order with plain labels", () => {
  assert.deepEqual(
    MILESTONES.map((id) => MILESTONE_LABELS[id]),
    ["Plan created", "Originality checked", "Retention checked", "Approved", "Exported"],
  );
});

test("before a plan exists the last stage is Export and nothing is reached", () => {
  const progress = milestoneProgress(createSession("T"));
  assert.equal(progress.latest, null);
  assert.equal(progress.label, EXPORT_STAGE_LABEL);
  assert.ok(progress.entries.every((entry) => !entry.done));
  assert.equal(progress.entries[0]?.detail, "not created yet");
});

test("the label follows the furthest milestone reached, even when earlier ones were skipped", () => {
  const base = planned();
  assert.equal(milestoneProgress(base).label, "Plan created");
  assert.equal(milestoneProgress(withOriginality(base, [])).label, "Originality checked");
  assert.equal(milestoneProgress(withEngagement(withOriginality(base, []), 80)).label, "Retention checked");
  assert.equal(milestoneProgress(approved(base)).label, "Approved");
  assert.equal(milestoneProgress({ ...base, exportedAt: AT }).label, "Exported");
  assert.equal(milestoneProgress(withOriginality({ ...base, exportedAt: AT }, [])).latest, "exported");
});

test("an export recorded without a plan does not change the Export label", () => {
  assert.equal(milestoneProgress({ ...createSession("T"), exportedAt: AT }).label, EXPORT_STAGE_LABEL);
});

test("a fresh plan shows its size and every later milestone as not done", () => {
  const entries = milestoneProgress(planned(), "UTC").entries;
  assert.deepEqual(
    entries.map(({ id, done, detail: text, outOfDate }) => [id, done, text, outOfDate]),
    [
      ["plan", true, "2 scenes, 3 shots", false],
      ["originality", false, "not run yet", false],
      ["retention", false, "not run yet", false],
      ["approved", false, "not approved yet", false],
      ["exported", false, "not exported yet", false],
    ],
  );
});

test("originality counts open moderate and high findings and leaves out dismissed ones", () => {
  const findings = [finding("a", "high"), finding("b", "moderate"), finding("c", "low"), finding("d", "high")];
  const session = withOriginality(planned(), findings, [dismissKey(findings[3] as OriginalityFinding)]);
  assert.equal(detail(session, "originality").detail, "2 possible similarities");
  assert.equal(detail(withOriginality(planned(), [finding("a", "moderate")]), "originality").detail, "1 possible similarity");
  const allDismissed = withOriginality(planned(), [findings[0] as OriginalityFinding], [dismissKey(findings[0] as OriginalityFinding)]);
  assert.equal(detail(allDismissed, "originality").detail, "no significant similarities");
  assert.equal(detail(withOriginality(planned(), [finding("c", "low")]), "originality").detail, "no significant similarities");
});

test("retention shows the overall score and band", () => {
  assert.equal(detail(withEngagement(planned(), 82), "retention").detail, "overall 82 · Solid");
  assert.equal(detail(withEngagement(planned(), null), "retention").detail, "no overall score yet");
});

test("reports for an earlier plan stay done but are marked out of date", () => {
  const session = withEngagement(withOriginality(planned(), [], [], "old"), 82, "old");
  assert.deepEqual(
    [detail(session, "originality").outOfDate, detail(session, "originality").done],
    [true, true],
  );
  assert.equal(detail(session, "retention").outOfDate, true);
  assert.equal(detail(withEngagement(planned(), 82), "retention").outOfDate, false);
});

test("approval shows the revision, and a plan changed after approval is no longer approved", () => {
  const session = approved(planned());
  assert.deepEqual([detail(session, "approved").done, detail(session, "approved").detail], [true, "revision 1"]);
  const edited = structuredClone(session);
  (edited.plan as ShotPlan).logline = "Changed";
  assert.deepEqual(
    [detail(edited, "approved").done, detail(edited, "approved").detail],
    [false, "plan changed since revision 1 was approved"],
  );
});

test("export time reads as day, month and 24-hour time", () => {
  assert.equal(exportedAtLabel(AT, "UTC"), "29 Nov, 14:05");
  assert.equal(detail({ ...planned(), exportedAt: AT }, "exported").detail, "29 Nov, 14:05");
});

test("stage index: story, questions, shot plan, then the milestone step once past the plan", () => {
  const fresh = createSession("T");
  assert.equal(stageIndexFor(fresh, null), 0);
  assert.equal(stageIndexFor({ ...fresh, answered: [{ question: "Q", answer: "A" }] }, null), 1);
  const base = planned();
  assert.equal(stageIndexFor(base, milestoneProgress(base).latest), 2);
  const checked = withOriginality(base, []);
  assert.equal(stageIndexFor(checked, milestoneProgress(checked).latest), 3);
  const signedOff = approved(base);
  assert.equal(stageIndexFor(signedOff, milestoneProgress(signedOff).latest), 3);
});

function reload(raw: unknown): StorySession[] {
  return parseSessions(JSON.stringify({ version: SESSIONS_STORAGE_VERSION, activeId: null, sessions: [raw] })).sessions;
}

test("exportedAt survives a save and reload", () => {
  const session = { ...planned(), exportedAt: AT };
  const [loaded] = parseSessions(JSON.stringify(serializeSessions([session], session.id))).sessions;
  assert.equal(loaded?.exportedAt, AT);
});

test("older sessions without exportedAt load unchanged", () => {
  const session = planned();
  const [loaded] = reload(session);
  assert.ok(loaded);
  assert.equal("exportedAt" in loaded, false);
  assert.equal(loaded.id, session.id);
});

test("a malformed exportedAt is dropped without losing the session", () => {
  for (const bad of ["yesterday", -5, 0, null, { at: 1 }]) {
    const [loaded] = reload({ ...planned(), exportedAt: bad });
    assert.ok(loaded, `session kept for ${JSON.stringify(bad)}`);
    assert.equal("exportedAt" in loaded, false);
  }
});
