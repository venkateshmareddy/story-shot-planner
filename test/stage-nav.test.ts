import assert from "node:assert/strict";
import test from "node:test";
import { createSession, type ChatMessage, type StorySession } from "../src/lib/session";
import {
  firstQuestionMessageId,
  messageElementId,
  milestoneAction,
  reachableStages,
  STAGE_TARGET_IDS,
  stageTarget,
  storyStartMessageId,
} from "../src/lib/stage-nav";
import { sourceNote } from "../src/lib/upload";

const agent = (id: string, text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id, role: "agent", text, ...extra });
const user = (id: string, text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id, role: "user", text, ...extra });

function session(overrides: Partial<StorySession>): StorySession {
  return { ...createSession("T"), ...overrides };
}

const source = { name: "lighthouse.txt", kind: "txt" as const, characters: 1200, text: "x" };

test("Story lands on the imported-story note when there is one", () => {
  const value = session({
    source,
    messages: [agent("hello", "Tap the microphone…"), agent("note", sourceNote(source)), agent("q1", "Who is the keeper?")],
  });
  assert.equal(storyStartMessageId(value), "note");
  assert.deepEqual(stageTarget(0, value), { tab: "chat", ids: [messageElementId("note"), STAGE_TARGET_IDS.chat] });
});

test("Story falls back to the first message, then to the chat itself", () => {
  assert.equal(storyStartMessageId(session({ messages: [user("idea", "A keeper"), agent("q1", "Who?")] })), "idea");
  assert.equal(storyStartMessageId(session({ source, messages: [agent("other", "Hello")] })), "other");
  assert.deepEqual(stageTarget(0, session({ messages: [] })), { tab: "chat", ids: [STAGE_TARGET_IDS.chat] });
});

test("an audio source note is found by its transcribed wording", () => {
  const audio = { ...source, name: "Voice note", kind: "audio" as const };
  const value = session({ source: audio, messages: [agent("hello", "Tap"), agent("note", sourceNote(audio))] });
  assert.equal(storyStartMessageId(value), "note");
});

test("Questions lands on the first interview question", () => {
  const value = session({
    source,
    answered: [{ question: "Who is the keeper?", answer: "An old man" }],
    pendingQuestion: "What does the light hold back?",
    messages: [
      agent("note", sourceNote(source)),
      agent("q1", "Strong opening.\n\nWho is the keeper?", { options: ["An old man"] }),
      user("a1", "An old man", { answerIndex: 0 }),
      agent("q2", "What does the light hold back?"),
    ],
  });
  assert.equal(firstQuestionMessageId(value), "q1");
  assert.deepEqual(stageTarget(1, value).ids, [messageElementId("q1"), STAGE_TARGET_IDS.chat]);
});

test("a pending first question is found before any answer", () => {
  const value = session({ pendingQuestion: "Who is the keeper?", messages: [agent("note", "Read it."), agent("q1", "Who is the keeper?")] });
  assert.equal(firstQuestionMessageId(value), "q1");
});

test("an edited question text still resolves through the first answer", () => {
  const value = session({
    answered: [{ question: "Something else", answer: "A" }],
    messages: [agent("note", "Read it."), agent("q1", "Who?"), user("a1", "A", { answerIndex: 0 })],
  });
  assert.equal(firstQuestionMessageId(value), "q1");
});

test("Questions goes to the top of the chat when nothing was asked", () => {
  const value = session({ messages: [agent("hello", "Tap the microphone…")] });
  assert.equal(firstQuestionMessageId(value), null);
  assert.deepEqual(stageTarget(1, value).ids, [messageElementId("hello"), STAGE_TARGET_IDS.chat]);
  assert.deepEqual(stageTarget(1, session({ messages: [] })).ids, [STAGE_TARGET_IDS.chat]);
});

test("Shot plan switches to the plan tab and its top", () => {
  assert.deepEqual(stageTarget(2, session({})), { tab: "plan", ids: [STAGE_TARGET_IDS.plan] });
});

test("reachable steps: up to the current one, and the shot plan once it exists", () => {
  assert.deepEqual(reachableStages(0, false), [0]);
  assert.deepEqual(reachableStages(1, false), [0, 1]);
  assert.deepEqual(reachableStages(2, true), [0, 1, 2]);
  assert.deepEqual(reachableStages(3, true), [0, 1, 2]);
});

test("each milestone line has its action", () => {
  assert.deepEqual(milestoneAction("plan"), { kind: "reveal", target: { tab: "plan", ids: [STAGE_TARGET_IDS.plan] } });
  assert.deepEqual(milestoneAction("originality"), { kind: "report", report: "originality" });
  assert.deepEqual(milestoneAction("retention"), { kind: "report", report: "engagement" });
  assert.deepEqual(milestoneAction("approved"), {
    kind: "reveal",
    target: { tab: "plan", ids: [STAGE_TARGET_IDS.approval, STAGE_TARGET_IDS.plan] },
  });
  assert.deepEqual(milestoneAction("exported"), { kind: "export" });
});

test("the Questions list has every interview question in order, with an answer preview, landing on the question", async () => {
  const { questionJumpItems } = await import("../src/lib/stage-nav.ts");
  const { DECIDE_ANSWER } = await import("../src/lib/story-context.ts");
  const session = {
    source: undefined,
    pendingQuestion: "How long should it be?",
    answered: [
      { question: "What happens in The Last Light?", answer: "A young man returns to his abandoned coastal hometown after a letter" },
      { question: "What kind of film is this?", answer: DECIDE_ANSWER },
    ],
    messages: [
      { id: "q1", role: "agent" as const, text: "What happens in The Last Light?" },
      { id: "a1", role: "user" as const, text: "A young man…", answerIndex: 0 },
      { id: "q2", role: "agent" as const, text: "Got it. What kind of film is this?" },
      { id: "a2", role: "user" as const, text: "You decide", answerIndex: 1 },
      { id: "q3", role: "agent" as const, text: "How long should it be?" },
    ],
  };
  const items = questionJumpItems(session);
  assert.deepEqual(items.map((item) => item.label), ["1  What happens in The Last Light?", "2  What kind of film is this?", "3  How long should it be?"]);
  assert.equal(items[1].detail, "You decide");
  assert.equal(items[2].detail, "Waiting for your answer");
  assert.equal(items[0].targetIds[0], "message-q1");
});

test("the Shot plan list has every scene with shots and seconds, landing on that scene", async () => {
  const { sceneJumpItems, sceneElementId } = await import("../src/lib/stage-nav.ts");
  const shot = { seconds: 5, framing: "", camera: "", characters: [], location: "", action: "", dialogue: [], emotion: "", sound: "" };
  const plan = { title: "T", logline: "", intent: "", characters: [], locations: [], reviewNotes: [], scenes: [{ title: "The Letter", shots: [shot, shot] }, { title: "", shots: [shot] }] };
  const items = sceneJumpItems(plan as never);
  assert.deepEqual(items.map((item) => [item.label, item.detail]), [["S01  The Letter", "2 shots · 10 s"], ["S02  Untitled scene", "1 shot · 5 s"]]);
  assert.equal(items[1].targetIds[0], sceneElementId({}, 1));
  assert.deepEqual(sceneJumpItems(null), []);
});
