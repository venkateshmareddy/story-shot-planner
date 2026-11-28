import { MAX_SESSION_TITLE } from "@/lib/session";

export const UNTITLED_PROJECT = "Untitled project";
const MAX_WORDS = 6;

function cleanLine(line: string): string {
  return line
    .replace(/^[\s#>*_\-–—"“”'‘’]+/, "")
    .replace(/[\s*_"“”'‘’]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Deterministic title suggestion from the creator's story. A short first line that reads like a title is kept as is;
 * otherwise the first few words of the first sentence are used. No model call; the creator can rename it any time.
 */
export function suggestTitle(text: string, fallbackName = ""): string {
  const lines = text.split(/\r?\n/).map(cleanLine).filter(Boolean);
  const first = lines[0] ?? "";
  const words = first.split(" ").filter(Boolean);
  if (words.length > 0 && words.length <= 8 && first.length <= 60 && !/[.!?]$/.test(first)) {
    return capitalise(first).slice(0, MAX_SESSION_TITLE);
  }
  const sentence = first.split(/(?<=[.!?])\s/)[0] ?? first;
  const short = sentence.split(" ").filter(Boolean).slice(0, MAX_WORDS).join(" ").replace(/[\s,;:.!?-]+$/, "");
  if (short) return capitalise(short).slice(0, MAX_SESSION_TITLE);
  const fromName = cleanLine(fallbackName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " "));
  return fromName ? capitalise(fromName).slice(0, MAX_SESSION_TITLE) : UNTITLED_PROJECT;
}
