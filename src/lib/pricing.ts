import type { UsageRecord } from "@/lib/usage";

/** USD per 1,000,000 tokens. */
export type ModelPrice = { input: number; output: number; cachedInput?: number };

/**
 * Verified prices only (D-039). Empty until the team confirms the rates for its assigned models:
 * a model with no entry here shows tokens and never a guessed dollar amount.
 */
export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {};

export function priceOf(model: string, prices: Readonly<Record<string, ModelPrice>> = MODEL_PRICES): ModelPrice | null {
  return prices[model] ?? null;
}

/** USD cost of one call, or null when its model has no verified price. */
export function costUsd(record: UsageRecord, prices: Readonly<Record<string, ModelPrice>> = MODEL_PRICES): number | null {
  const price = priceOf(record.model, prices);
  if (!price) return null;
  const cached = Math.min(record.cachedTokens ?? 0, record.inputTokens);
  const fresh = record.inputTokens - cached;
  return (fresh * price.input + cached * (price.cachedInput ?? price.input) + record.outputTokens * price.output) / 1_000_000;
}

/** Total USD across calls, or null unless every call that used tokens has a verified price. */
export function totalCostUsd(records: readonly UsageRecord[], prices: Readonly<Record<string, ModelPrice>> = MODEL_PRICES): number | null {
  let total = 0;
  for (const record of records) {
    if (record.totalTokens === 0) continue;
    const cost = costUsd(record, prices);
    if (cost === null) return null;
    total += cost;
  }
  return total;
}

export function formatUsd(value: number): string {
  return value < 0.01 ? `$${value.toFixed(4)}` : `$${value.toFixed(2)}`;
}
