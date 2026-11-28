import assert from "node:assert/strict";
import test from "node:test";
import { cleanShotWhy } from "../src/lib/server/plan-generation";
import { createSession } from "../src/lib/session";
import { findQuote, viewShotWhy } from "../src/lib/shot-why";

const story = "The village turned away. Mara returns with her lantern, and Theo looks up. “Is that you?” he whispers.";

function session() {
  return {
    ...createSession("Wolf"),
    source: { name: "story.txt", kind: "txt" as const, characters: story.length, text: story },
    answered: [{ question: "How should the ending feel?", answer: "I want the audience to feel quiet relief." }],
  };
}

test("findQuote ignores case, punctuation and spacing but needs two words", () => {
  assert.ok(findQuote(story, "mara  RETURNS with her lantern"));
  assert.ok(findQuote(story, "is that you"));
  assert.equal(findQuote(story, "Mara"), null);
  assert.equal(findQuote(story, "the wolf is here"), null);
});

test("a verified explanation links the story passage and the creator's answer", () => {
  const view = viewShotWhy(
    { why: { storyQuote: "Mara returns with her lantern", directionQuote: "feel quiet relief", choice: "Hold on Theo." } },
    session(),
  );
  assert.equal(view.kind, "explained");
  if (view.kind !== "explained") return;
  assert.equal(view.story.status, "found");
  assert.equal(view.story.match, "Mara returns with her lantern");
  assert.equal(view.direction.status, "found");
  assert.equal(view.direction.from, "How should the ending feel?");
  assert.equal(view.suggestion, false);
});

test("unverifiable quotes are flagged and the choice is labelled a suggestion", () => {
  const view = viewShotWhy(
    { why: { storyQuote: "the wolf burst through the gate", directionQuote: "make it terrifying", choice: "Go wide." } },
    session(),
  );
  assert.equal(view.kind === "explained" && view.story.status, "not-found");
  assert.equal(view.kind === "explained" && view.direction.status, "not-found");
  assert.equal(view.kind === "explained" && view.suggestion, true);
});

test("a shot without an explanation shows the gap", () => {
  assert.deepEqual(viewShotWhy({ why: null }, session()), { kind: "none" });
  assert.deepEqual(viewShotWhy({}, session()), { kind: "none" });
});

test("cleanShotWhy clips long text and drops an empty explanation", () => {
  const long = "word ".repeat(200);
  const kept = cleanShotWhy({ why: { storyQuote: long, directionQuote: "", choice: long } });
  assert.ok(kept.why && kept.why.storyQuote.length <= 240 && kept.why.choice.length <= 420);
  assert.equal(cleanShotWhy({ why: { storyQuote: "a b", directionQuote: "", choice: "  " } }).why, null);
});

test("ids and explanations carry over when a model returns an unchanged scene", async () => {
  const { ensurePlanIds, stripAppFields } = await import("../src/lib/plan-ids");
  const shot = { seconds: 3, framing: "CU", camera: "Static", characters: [], location: "Hill", action: "Theo looks up", dialogue: [], emotion: "relief", sound: "wind" };
  const base = ensurePlanIds({
    title: "T", logline: "", intent: "", characters: [], locations: [], reviewNotes: [],
    scenes: [{ title: "One", shots: [{ ...shot, why: { storyQuote: "Theo looks up", directionQuote: "", choice: "Hold." } }] }],
  });
  const back = ensurePlanIds(stripAppFields(base), base);
  assert.equal(back.scenes[0].shots[0].why?.choice, "Hold.");
  assert.equal(back.scenes[0].shots[0].id, base.scenes[0].shots[0].id);
});
