import assert from "node:assert/strict";
import test from "node:test";
import { approvalStatus, approvePlan, findReviewIssues } from "../src/lib/approval";
import { ensurePlanIds } from "../src/lib/plan-ids";
import { createSession } from "../src/lib/session";
import type { ShotPlan } from "../src/lib/story-planning";

const shot = (action: string, seconds = 4) => ({
  seconds, framing: "Wide", camera: "Static", characters: [], location: "Hill", action, dialogue: [], emotion: "calm", sound: "wind",
});

function session(overrides: Partial<ShotPlan> = {}) {
  const plan: ShotPlan = ensurePlanIds({
    title: "T", logline: "L", intent: "I", characters: [], locations: [],
    scenes: [{ title: "One", shots: [shot("Boy runs")] }],
    reviewNotes: [], ...overrides,
  });
  return { ...createSession("T"), plan };
}

test("a plan with no approval is a draft", () => {
  assert.deepEqual(approvalStatus(session()), { state: "draft", revision: 1, lastApproved: null });
});

test("approval captures the revision; editing opens a new draft", () => {
  const result = approvePlan(session(), [], 1000);
  assert.ok(result.ok);
  const approved = result.session;
  assert.deepEqual(approvalStatus(approved), { state: "approved", revision: 1, approvedAt: 1000 });
  const edited = structuredClone(approved);
  if (edited.plan) edited.plan.scenes[0].shots[0].action = "Boy walks";
  assert.deepEqual(approvalStatus(edited), { state: "draft", revision: 2, lastApproved: 1 });
  const again = approvePlan(edited, [], 2000);
  assert.ok(again.ok && again.session.approval?.revision === 2);
});

test("warnings must be fixed or accepted; blockers cannot be accepted", () => {
  const flagged = session({ reviewNotes: ["Assumption: the village is small."] });
  const issues = findReviewIssues(flagged);
  assert.equal(issues.length, 1);
  assert.equal(approvePlan(flagged, [], 1).ok, false);
  assert.equal(approvePlan(flagged, [issues[0].id], 1).ok, true);
  const empty = session({ scenes: [{ title: "One", shots: [] }] });
  const blockers = findReviewIssues(empty).filter((issue) => issue.severity === "blocker");
  assert.equal(approvePlan(empty, findReviewIssues(empty).map((issue) => issue.id), 1).ok, false);
  assert.ok(blockers.length > 0);
});

test("a pending proposal is flagged", () => {
  const withPending = { ...session(), messages: [{ id: "m", role: "agent" as const, text: "x", status: "pending" as const }] };
  assert.ok(findReviewIssues(withPending).some((issue) => issue.id === "pending-proposal"));
});
