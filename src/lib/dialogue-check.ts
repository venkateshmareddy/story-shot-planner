import type { ShotPlan } from "@/lib/story-planning";

export type DialogueFinding =
  | {
      kind: "differs";
      sceneIndex: number;
      shotIndex: number;
      lineIndex: number;
      speaker: string;
      planLine: string;
      /** The closest line in the story, when one is close enough to offer as the replacement. */
      storyLine?: string;
    }
  | { kind: "repeated"; sceneIndex: number; shotIndex: number; lineIndex: number; speaker: string; planLine: string }
  | { kind: "missing"; storyLine: string };

const MAX_STORY_LINE_CHARS = 400;
const MIN_MISSING_WORDS = 5;
const MIN_SUGGESTION_COVERAGE = 0.5;
const MISSING_COVERAGE = 0.8;
const MAX_MISSING = 8;
const QUOTED = /[“"]([^”"]{2,400})[”"]/g;

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/'/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function wordsOf(normalized: string): string[] {
  return normalized ? normalized.split(" ") : [];
}

function coverage(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  const shared = a.filter((word) => setB.has(word)).length;
  return shared / Math.max(a.length, b.length);
}

function occurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) return count;
    count += 1;
    from = at + needle.length;
  }
}

type Span = { raw: string; norm: string };

function quotedSpans(story: string): Span[] {
  const spans: Span[] = [];
  for (const match of story.matchAll(QUOTED)) {
    const raw = match[1].trim().slice(0, MAX_STORY_LINE_CHARS);
    const norm = normalizeText(raw);
    if (norm) spans.push({ raw, norm });
  }
  return spans;
}

/** Lines that follow each other in the story, joined, so a line split by narration still matches. */
function joinedCandidates(spans: readonly Span[]): string[] {
  const joined: string[] = [];
  for (let index = 0; index < spans.length; index += 1) {
    joined.push(spans[index].norm);
    if (index + 1 < spans.length) joined.push(`${spans[index].norm} ${spans[index + 1].norm}`);
    if (index + 2 < spans.length) joined.push(`${spans[index].norm} ${spans[index + 1].norm} ${spans[index + 2].norm}`);
  }
  return joined;
}

/**
 * Compares the plan's dialogue with the creator's story, in code. Flags lines that differ from the story, lines used
 * more often than the story has them, and quoted story lines the plan never uses. A finding is a warning to review.
 */
export function checkDialogue(plan: ShotPlan, storyText: string): DialogueFinding[] {
  const storyNorm = ` ${normalizeText(storyText)} `;
  if (storyNorm.trim() === "") return [];
  const spans = quotedSpans(storyText);
  const candidates = joinedCandidates(spans);
  const findings: DialogueFinding[] = [];
  const used = new Map<string, number>();
  const planNorms: string[] = [];

  for (const [sceneIndex, scene] of plan.scenes.entries()) {
    for (const [shotIndex, shot] of scene.shots.entries()) {
      planNorms.push(normalizeText(shot.action));
      for (const [lineIndex, line] of shot.dialogue.entries()) {
        const norm = normalizeText(line.line);
        if (!norm) continue;
        planNorms.push(norm);
        const inStory = storyNorm.includes(` ${norm} `);
        const inJoined = candidates.some((candidate) => candidate.includes(norm));
        const where = { sceneIndex, shotIndex, lineIndex, speaker: line.speaker, planLine: line.line };
        if (!inStory && !inJoined) {
          const words = wordsOf(norm);
          let best: { raw: string; score: number } | null = null;
          for (const span of spans) {
            const score = coverage(words, wordsOf(span.norm));
            if (!best || score > best.score) best = { raw: span.raw, score };
          }
          findings.push({
            kind: "differs",
            ...where,
            ...(best && best.score >= MIN_SUGGESTION_COVERAGE ? { storyLine: best.raw } : {}),
          });
          continue;
        }
        const count = (used.get(norm) ?? 0) + 1;
        used.set(norm, count);
        const exact = spans.filter((span) => span.norm === norm).length;
        const allowed = spans.length === 0 ? Math.max(1, occurrences(storyNorm, ` ${norm} `)) : exact > 0 ? exact : 1;
        if (count > allowed) findings.push({ kind: "repeated", ...where });
      }
    }
  }

  const planText = ` ${planNorms.join(" ")} `;
  const planWords = new Set(wordsOf(planText.trim()));
  const seen = new Set<string>();
  for (const span of spans) {
    const words = wordsOf(span.norm);
    if (words.length < MIN_MISSING_WORDS || seen.has(span.norm)) continue;
    seen.add(span.norm);
    const covered = planText.includes(` ${span.norm} `) || words.filter((word) => planWords.has(word)).length / words.length >= MISSING_COVERAGE;
    if (!covered) findings.push({ kind: "missing", storyLine: span.raw });
    if (findings.filter((finding) => finding.kind === "missing").length >= MAX_MISSING) break;
  }
  return findings;
}
