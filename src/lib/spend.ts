import { formatUsd, totalCostUsd } from "@/lib/pricing";
import type { StorySession } from "@/lib/session";
import type { UsageRecord } from "@/lib/usage";

export type PaidAction = "plan" | "refine" | "expert" | "originality" | "engagement";

export type TokenEstimate = { low: number; high: number };

const CHARS_PER_TOKEN = 4;
const INSTRUCTION_TOKENS = 3_000;
const OUTLINE_OUTPUT_TOKENS = 1_500;
const SCENE_OUTPUT_TOKENS = 1_200;
const TYPICAL_SCENES = { low: 4, high: 10 };

/** Steps whose past calls tell us what this kind of action usually costs in this project. */
const HISTORY_STEPS: Record<Exclude<PaidAction, "plan">, readonly string[]> = {
  refine: ["refine"],
  expert: ["orchestrator", "story-analyst", "cinematography-director", "sound-director", "editing-director", "continuity-reviewer"],
  originality: ["originality"],
  engagement: ["engagement"],
};

/** Typical totals when the project has no history for an action yet. */
const DEFAULT_TOKENS: Record<Exclude<PaidAction, "plan">, TokenEstimate> = {
  refine: { low: 6_000, high: 25_000 },
  expert: { low: 8_000, high: 30_000 },
  originality: { low: 8_000, high: 25_000 },
  engagement: { low: 15_000, high: 50_000 },
};

function storyTokens(session: Pick<StorySession, "title" | "source" | "answered">): number {
  const source = session.source?.text.length ?? 0;
  const answers = session.answered.reduce((sum, exchange) => sum + exchange.question.length + exchange.answer.length, 0);
  return Math.ceil((Math.min(source, 60_000) + answers + session.title.length) / CHARS_PER_TOKEN);
}

function round(value: number): number {
  return value < 1_000 ? Math.round(value / 50) * 50 : Math.round(value / 500) * 500;
}

/** A rough range, in tokens, for one paid action. Based on this project's own past calls when there are any. */
export function estimateTokens(action: PaidAction, session: Pick<StorySession, "title" | "source" | "answered" | "usage">): TokenEstimate {
  if (action === "plan") {
    const input = storyTokens(session) + INSTRUCTION_TOKENS;
    const outline = input + OUTLINE_OUTPUT_TOKENS;
    const scene = input + SCENE_OUTPUT_TOKENS;
    return { low: round(outline + TYPICAL_SCENES.low * scene), high: round(outline + TYPICAL_SCENES.high * scene) };
  }
  const steps = HISTORY_STEPS[action];
  const past = session.usage.filter((record) => steps.includes(record.step) && record.totalTokens > 0);
  if (past.length === 0) return DEFAULT_TOKENS[action];
  const totals = past.map((record) => record.totalTokens);
  return { low: round(Math.min(...totals)), high: round(Math.max(...totals)) };
}

export function formatTokens(value: number): string {
  if (value >= 10_000) return `${Math.round(value / 1_000)}k`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(value);
}

export function formatEstimate(estimate: TokenEstimate): string {
  return estimate.low === estimate.high ? `about ${formatTokens(estimate.low)} tokens` : `about ${formatTokens(estimate.low)}–${formatTokens(estimate.high)} tokens`;
}

export function sumTokens(records: readonly UsageRecord[]): number {
  return records.reduce((sum, record) => sum + record.totalTokens, 0);
}

/** The text shown where a paid action starts: the estimate, and what is left of the creator's token budget. */
export function estimateLine(estimate: TokenEstimate, budget: number, usedTokens: number): string {
  const base = `Estimated cost: ${formatEstimate(estimate)}.`;
  if (budget <= 0) return base;
  const left = budget - usedTokens;
  if (left <= 0) return `${base} You are over your ${formatTokens(budget)}-token budget.`;
  return `${base} ${formatTokens(left)} left of your ${formatTokens(budget)}-token budget${estimate.high > left ? ", so this may go over" : ""}.`;
}

export type ProjectSpend = { tokens: number; calls: number; shots: number; tokensPerShot: number | null; usd: number | null };

/** What this project's model calls have used so far, with the average per shot of the current plan. */
export function projectSpend(session: Pick<StorySession, "usage" | "plan">): ProjectSpend {
  const shots = session.plan?.scenes.reduce((sum, scene) => sum + scene.shots.length, 0) ?? 0;
  const tokens = sumTokens(session.usage);
  return {
    tokens,
    calls: session.usage.length,
    shots,
    tokensPerShot: shots > 0 ? Math.round(tokens / shots) : null,
    usd: session.usage.length > 0 ? totalCostUsd(session.usage) : null,
  };
}

export function spendLine(spend: ProjectSpend): string {
  const parts = [`${spend.tokens.toLocaleString("en")} tokens over ${spend.calls} call${spend.calls === 1 ? "" : "s"}`];
  if (spend.tokensPerShot !== null) parts.push(`about ${spend.tokensPerShot.toLocaleString("en")} per shot`);
  if (spend.usd !== null) parts.push(`${formatUsd(spend.usd)}${spend.shots > 0 ? ` (${formatUsd(spend.usd / spend.shots)} per shot)` : ""}`);
  return parts.join(" · ");
}
