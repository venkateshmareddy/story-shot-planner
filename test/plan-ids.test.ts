import assert from "node:assert/strict";
import test from "node:test";
import { ensurePlanIds, findShot, sceneSeconds, shotLabel, stripAppFields } from "../src/lib/plan-ids";
import { planSignature } from "../src/lib/session";
import { planRequest, type ShotPlan } from "../src/lib/story-planning";

const shot = (action: string, seconds = 4) => ({
  seconds,
  framing: "Close-up",
  camera: "Static",
  characters: ["Mara"],
  location: "Village",
  action,
  dialogue: [],
  emotion: "relief",
  sound: "wind",
});

function plan(): ShotPlan {
  return {
    title: "T",
    logline: "L",
    intent: "I",
    characters: [],
    locations: [],
    scenes: [
      { title: "The first cry", shots: [shot("a"), shot("b")] },
      { title: "The real wolf", shots: [shot("c")] },
    ],
    reviewNotes: [],
  };
}

function counter(prefix: string) {
  let n = 0;
  return () => `${prefix}${++n}`;
}

test("ensurePlanIds gives every scene and shot a unique id", () => {
  const result = ensurePlanIds(plan(), null, counter("sc"), counter("sh"));
  assert.deepEqual(result.scenes.map((scene) => scene.id), ["sc1", "sc2"]);
  assert.deepEqual(result.scenes.flatMap((scene) => scene.shots.map((s) => s.id)), ["sh1", "sh2", "sh3"]);
});

test("ensurePlanIds is idempotent and keeps existing ids", () => {
  const once = ensurePlanIds(plan(), null, counter("sc"), counter("sh"));
  const twice = ensurePlanIds(once, null, counter("x"), counter("y"));
  assert.deepEqual(twice, once);
});

test("ids survive a model rewrite that returns the plan without ids", () => {
  const base = ensurePlanIds(plan(), null, counter("sc"), counter("sh"));
  const edited = stripAppFields(base);
  edited.scenes[0].shots[1] = shot("b changed");
  edited.scenes.splice(1, 0, { title: "New scene", shots: [shot("n")] });
  const result = ensurePlanIds(edited, base, counter("scN"), counter("shN"));
  assert.equal(result.scenes[0].id, "sc1");
  assert.equal(result.scenes[0].shots[0].id, "sh1");
  assert.equal(result.scenes[0].shots[1].id, "sh2");
  assert.equal(result.scenes[1].id, "scN1");
  assert.equal(result.scenes[2].id, "sc2");
  assert.equal(result.scenes[2].shots[0].id, "sh3");
});

test("removed scenes do not lend their ids to unrelated scenes", () => {
  const base = ensurePlanIds(plan(), null, counter("sc"), counter("sh"));
  const edited = stripAppFields(base);
  edited.scenes.shift();
  const result = ensurePlanIds(edited, base, counter("scN"), counter("shN"));
  assert.equal(result.scenes[0].id, "sc2");
});

test("duplicate ids are replaced so ids stay unique", () => {
  const base = ensurePlanIds(plan(), null, counter("sc"), counter("sh"));
  base.scenes[1].id = base.scenes[0].id;
  const result = ensurePlanIds(base, null, counter("fix"), counter("fixsh"));
  assert.notEqual(result.scenes[0].id, result.scenes[1].id);
});

test("planSignature ignores ids so reports stay current after ids are added", () => {
  const plain = plan();
  assert.equal(planSignature(plain), planSignature(ensurePlanIds(plain)));
});

test("planRequest drops ids so models never see them", () => {
  const withIds = ensurePlanIds(plan());
  const parsed = planRequest.parse(withIds);
  assert.ok(parsed.scenes.every((scene) => !("id" in scene) && scene.shots.every((s) => !("id" in s))));
});

test("findShot, shotLabel and sceneSeconds", () => {
  const base = ensurePlanIds(plan(), null, counter("sc"), counter("sh"));
  const found = findShot(base, "sh3");
  assert.equal(found?.sceneIndex, 1);
  assert.equal(shotLabel(1, 0), "2.1");
  assert.equal(sceneSeconds(base.scenes[0]), 8);
  assert.equal(findShot(base, "nope"), null);
});
