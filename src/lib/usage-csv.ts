import { costUsd, MODEL_PRICES, type ModelPrice } from "@/lib/pricing";
import type { StorySession } from "@/lib/session";

export const USAGE_CSV_HEADER = [
  "timestamp",
  "project",
  "scene_id",
  "shot_id",
  "step",
  "call",
  "model",
  "input_tokens",
  "output_tokens",
  "cached_input_tokens",
  "images",
  "gpu_seconds",
  "usd_cost",
] as const;

const FORMULA_START = /^[=+\-@\t\r]/;

/** Quotes a cell and defuses spreadsheet formulas: a text cell that starts with = + - or @ would run as one. */
export function csvCell(value: string | number): string {
  const text = String(value);
  const safe = typeof value === "string" && FORMULA_START.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One row per model call, for the hackathon submission. Costs stay blank unless the model has a verified price. */
export function usageCsv(sessions: readonly StorySession[], prices: Readonly<Record<string, ModelPrice>> = MODEL_PRICES): string {
  const rows: string[] = [USAGE_CSV_HEADER.join(",")];
  for (const session of sessions) {
    for (const record of session.usage) {
      const cost = costUsd(record, prices);
      const cells: (string | number)[] = [
        record.at ? new Date(record.at).toISOString() : "",
        session.title,
        record.sceneId ?? "",
        record.shotId ?? "",
        record.step,
        record.call ?? "",
        record.model,
        record.inputTokens,
        record.outputTokens,
        record.cachedTokens ?? 0,
        record.images ?? 0,
        0,
        cost === null ? "" : cost.toFixed(6),
      ];
      rows.push(cells.map(csvCell).join(","));
    }
  }
  return `${rows.join("\r\n")}\r\n`;
}
