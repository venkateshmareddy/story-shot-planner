import type { StorySession } from "@/lib/session";
import type { ShotPlan } from "@/lib/story-planning";

type Shot = ShotPlan["scenes"][number]["shots"][number];

export type QuoteMatch = { start: number; end: number };

const WORD = /[\p{L}\p{N}']+/gu;
const MIN_QUOTE_WORDS = 2;
const PASSAGE_CONTEXT = 90;

function escapeWord(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Finds `quote` in `text` ignoring case, punctuation and spacing differences. Quotes under two words never match. */
export function findQuote(text: string, quote: string): QuoteMatch | null {
  const words = quote.match(WORD);
  if (!words || words.length < MIN_QUOTE_WORDS) return null;
  const pattern = new RegExp(words.map((word) => escapeWord(word)).join("[^\\p{L}\\p{N}']+"), "iu");
  const match = pattern.exec(text);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

export type DirectionOrigin = { from: string; text: string };

/** Everything the creator said that a direction quote may come from: their answers and facts they stated. */
export function directionOrigins(session: Pick<StorySession, "answered" | "context">): DirectionOrigin[] {
  const answers = session.answered.map((exchange) => ({ from: exchange.question, text: exchange.answer }));
  const facts = (session.context?.facts ?? [])
    .filter((fact) => fact.source === "user")
    .map((fact) => ({ from: fact.label, text: fact.value }));
  return [...answers, ...facts];
}

export type ShotWhyView =
  | { kind: "none" }
  | {
      kind: "explained";
      story: { quote: string; status: "found" | "not-found" | "none"; before: string; match: string; after: string };
      direction: { quote: string; status: "found" | "not-found" | "none"; from: string };
      choice: string;
      /** True when no creator direction backs the explanation: the choice is the AI's own suggestion. */
      suggestion: boolean;
    };

function passage(text: string, match: QuoteMatch): { before: string; match: string; after: string } {
  const start = Math.max(0, match.start - PASSAGE_CONTEXT);
  const end = Math.min(text.length, match.end + PASSAGE_CONTEXT);
  return {
    before: `${start > 0 ? "…" : ""}${text.slice(start, match.start)}`,
    match: text.slice(match.start, match.end),
    after: `${text.slice(match.end, end)}${end < text.length ? "…" : ""}`,
  };
}

/** Checks a shot's explanation against the creator's own story and answers, so the panel shows what is verified. */
export function viewShotWhy(shot: Pick<Shot, "why">, session: Pick<StorySession, "source" | "answered" | "context">): ShotWhyView {
  const why = shot.why;
  if (!why?.choice.trim()) return { kind: "none" };
  const storyQuote = why.storyQuote.trim();
  const directionQuote = why.directionQuote.trim();
  const sourceText = session.source?.text ?? "";
  const storyMatch = storyQuote && sourceText ? findQuote(sourceText, storyQuote) : null;
  const story = storyQuote
    ? storyMatch
      ? { quote: storyQuote, status: "found" as const, ...passage(sourceText, storyMatch) }
      : { quote: storyQuote, status: "not-found" as const, before: "", match: "", after: "" }
    : { quote: "", status: "none" as const, before: "", match: "", after: "" };
  let from = "";
  const found = directionQuote ? directionOrigins(session).find((origin) => findQuote(origin.text, directionQuote)) : undefined;
  if (found) from = found.from;
  const direction = directionQuote
    ? { quote: directionQuote, status: found ? ("found" as const) : ("not-found" as const), from }
    : { quote: "", status: "none" as const, from: "" };
  return { kind: "explained", story, direction, choice: why.choice.trim(), suggestion: direction.status !== "found" };
}
