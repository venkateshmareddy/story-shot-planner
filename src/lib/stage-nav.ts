import type { MilestoneId } from "@/lib/milestones";
import type { ReportId } from "@/lib/quick-actions";
import type { StorySession } from "@/lib/session";
import { DECIDE_ANSWER, SKIPPED_ANSWER } from "@/lib/story-context";
import type { ShotPlan } from "@/lib/story-planning";
import { sourceNoteLead } from "@/lib/upload";

/** DOM ids the project stage bar scrolls to; the panels render them. */
export const STAGE_TARGET_IDS = {
  chat: "conversation-log",
  plan: "shot-plan-top",
  approval: "plan-approval",
} as const;

export function messageElementId(messageId: string): string {
  return `message-${messageId}`;
}

export type WorkspaceTab = "chat" | "plan";

/** Where a stage click lands; `ids` are tried in order, so a missing element falls back to its section. */
export type StageTarget = { tab: WorkspaceTab; ids: string[] };

type NavSession = Pick<StorySession, "messages" | "source" | "answered" | "pendingQuestion">;

/** The imported-story note when there is one, otherwise the first message. */
export function storyStartMessageId(session: NavSession): string | null {
  const { messages, source } = session;
  if (source && source.kind !== "suggestion") {
    const lead = sourceNoteLead(source);
    const note = messages.find((message) => message.role === "agent" && message.text.startsWith(lead));
    if (note) return note.id;
  }
  return messages[0]?.id ?? null;
}

/** The first interview question the creative director asked; null when there is none. */
export function firstQuestionMessageId(session: NavSession): string | null {
  const { messages } = session;
  const questions = [...session.answered.map((exchange) => exchange.question), session.pendingQuestion ?? ""]
    .map((question) => question.trim())
    .filter(Boolean);
  const asked = messages.find(
    (message) => message.role === "agent" && questions.some((question) => message.text.trim().endsWith(question)),
  );
  if (asked) return asked.id;
  const firstAnswer = messages.findIndex((message) => message.role === "user" && message.answerIndex !== undefined);
  return firstAnswer > 0 ? (messages.slice(0, firstAnswer).findLast((message) => message.role === "agent")?.id ?? null) : null;
}

/** Steps a creator can jump back to: everything up to the current step, and the shot plan once it exists. */
export function reachableStages(current: number, hasPlan: boolean): number[] {
  const last = hasPlan ? 2 : Math.min(current, 2);
  return Array.from({ length: last + 1 }, (_, index) => index);
}

export function stageTarget(index: number, session: NavSession): StageTarget {
  if (index >= 2) return { tab: "plan", ids: [STAGE_TARGET_IDS.plan] };
  const messageId = index === 0 ? storyStartMessageId(session) : (firstQuestionMessageId(session) ?? session.messages[0]?.id ?? null);
  return { tab: "chat", ids: messageId ? [messageElementId(messageId), STAGE_TARGET_IDS.chat] : [STAGE_TARGET_IDS.chat] };
}

export type MilestoneAction =
  | { kind: "reveal"; target: StageTarget }
  | { kind: "report"; report: ReportId }
  | { kind: "export" };

export function milestoneAction(id: MilestoneId): MilestoneAction {
  switch (id) {
    case "plan":
      return { kind: "reveal", target: { tab: "plan", ids: [STAGE_TARGET_IDS.plan] } };
    case "originality":
      return { kind: "report", report: "originality" };
    case "retention":
      return { kind: "report", report: "engagement" };
    case "approved":
      return { kind: "reveal", target: { tab: "plan", ids: [STAGE_TARGET_IDS.approval, STAGE_TARGET_IDS.plan] } };
    case "exported":
      return { kind: "export" };
  }
}

/** One line in a stage's jump list: where it lands and what it shows. */
export type JumpItem = { id: string; label: string; detail: string; targetIds: string[] };

const clip = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
};

function answerPreview(answer: string): string {
  if (answer === DECIDE_ANSWER) return "You decide";
  if (answer === SKIPPED_ANSWER) return "Skipped";
  return clip(answer, 60);
}

/** Every interview question in order (answered, then the one still open), landing on the question in the chat. */
export function questionJumpItems(session: NavSession): JumpItem[] {
  const { messages } = session;
  const items: JumpItem[] = [];
  session.answered.forEach((exchange, index) => {
    const answerAt = messages.findIndex((message) => message.role === "user" && message.answerIndex === index);
    const asked = answerAt > 0 ? messages.slice(0, answerAt).findLast((message) => message.role === "agent") : undefined;
    const target = asked ?? messages[answerAt];
    if (!target || exchange.question === "Additional direction") return;
    items.push({
      id: `question-${index}`,
      label: `${index + 1}  ${clip(exchange.question, 70)}`,
      detail: answerPreview(exchange.answer),
      targetIds: [messageElementId(target.id), STAGE_TARGET_IDS.chat],
    });
  });
  const pending = session.pendingQuestion?.trim();
  if (pending) {
    const asked = messages.findLast((message) => message.role === "agent" && message.text.trim().endsWith(pending));
    if (asked) {
      items.push({
        id: "question-pending",
        label: `${items.length + 1}  ${clip(pending, 70)}`,
        detail: "Waiting for your answer",
        targetIds: [messageElementId(asked.id), STAGE_TARGET_IDS.chat],
      });
    }
  }
  return items;
}

/** The scene's element id in the story editor; scenes without a stable id fall back to their position. */
export function sceneElementId(scene: { id?: string }, index: number): string {
  return scene.id ? `scene-${scene.id}` : `scene-at-${index}`;
}

/** Every scene of the plan, landing on that scene in the story editor. */
export function sceneJumpItems(plan: ShotPlan | null): JumpItem[] {
  if (!plan) return [];
  return plan.scenes.map((scene, index) => {
    const seconds = Math.round(scene.shots.reduce((sum, shot) => sum + Math.max(shot.seconds, 0), 0));
    const shots = scene.shots.length;
    return {
      id: `scene-${index}`,
      label: `S${String(index + 1).padStart(2, "0")}  ${clip(scene.title || "Untitled scene", 60)}`,
      detail: `${shots} ${shots === 1 ? "shot" : "shots"} · ${seconds} s`,
      targetIds: [sceneElementId(scene as { id?: string }, index), STAGE_TARGET_IDS.plan],
    };
  });
}

/** Story editor listens for this to unfold a scene before the stage bar scrolls to it. */
export const OPEN_SCENE_EVENT = "story:open-scene";
