export const MIN_SHOT_SECONDS = 1;
export const MAX_SHOT_SECONDS = 600;
export const SHOT_SECONDS_HINT = "Enter a number of 1 or more.";

/** Keeps what can still become a valid length while typing: digits and at most one decimal point. */
export function sanitizeSecondsInput(text: string): string {
  const kept = text.replace(/[^\d.]/g, "");
  const dot = kept.indexOf(".");
  return dot === -1 ? kept : `${kept.slice(0, dot + 1)}${kept.slice(dot + 1).replace(/\./g, "")}`;
}

/** A shot length the plan accepts: a plain number from 1 to 600 seconds, else null. */
export function parseShotSeconds(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= MIN_SHOT_SECONDS && value <= MAX_SHOT_SECONDS ? value : null;
}
