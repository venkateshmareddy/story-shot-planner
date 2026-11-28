import assert from "node:assert/strict";
import test from "node:test";
import { checkDialogue } from "../src/lib/dialogue-check";
import type { ShotPlan } from "../src/lib/story-planning";

const STORY =
  "The boy ran to the village. “Wolf!” he cried. “There’s a wolf at the sheep!” The men laughed. " +
  "Later he whispered, “Please believe me, there is a real wolf this time.” Nobody came.";

const shot = (lines: string[]) => ({
  seconds: 3, framing: "CU", camera: "Static", characters: [], location: "Hill", action: "The boy runs.",
  dialogue: lines.map((line) => ({ speaker: "Boy", line, delivery: "" })), emotion: "fear", sound: "wind",
});

function plan(...shots: string[][]): ShotPlan {
  return { title: "T", logline: "", intent: "", characters: [], locations: [], reviewNotes: [], scenes: [{ title: "One", shots: shots.map(shot) }] };
}

test("exact lines, ignoring case and punctuation, are not flagged", () => {
  const findings = checkDialogue(plan(["wolf", "There's a wolf at the sheep"], ["Please believe me, there is a real wolf this time"]), STORY);
  assert.equal(findings.filter((f) => f.kind !== "missing").length, 0);
});

test("a line split by narration still matches the story", () => {
  assert.equal(checkDialogue(plan(["Wolf! There's a wolf at the sheep!"]), STORY).filter((f) => f.kind === "differs").length, 0);
});

test("a changed line is flagged with the closest story wording", () => {
  const findings = checkDialogue(plan(["Wolf! There is a wolf near the sheep!"]), STORY);
  const differs = findings.find((f) => f.kind === "differs");
  assert.ok(differs && differs.kind === "differs");
  assert.equal(differs.storyLine, "There’s a wolf at the sheep!");
});

test("a line used more often than the story has it is flagged", () => {
  const findings = checkDialogue(plan(["Wolf!"], ["Wolf!"]), STORY);
  assert.equal(findings.filter((f) => f.kind === "repeated").length, 1);
});

test("a quoted story line the plan never uses is reported as missing", () => {
  const findings = checkDialogue(plan(["Wolf!"]), STORY);
  const missing = findings.filter((f) => f.kind === "missing");
  assert.ok(missing.some((f) => f.kind === "missing" && f.storyLine.startsWith("Please believe me")));
});

test("an empty story produces no findings", () => {
  assert.deepEqual(checkDialogue(plan(["Anything"]), "   "), []);
});
