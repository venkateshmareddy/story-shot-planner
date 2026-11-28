import assert from "node:assert/strict";
import test from "node:test";
import { costUsd, totalCostUsd } from "../src/lib/pricing";
import { createSession } from "../src/lib/session";
import { estimateLine, estimateTokens, projectSpend } from "../src/lib/spend";
import { csvCell, USAGE_CSV_HEADER, usageCsv } from "../src/lib/usage-csv";
import type { UsageRecord } from "../src/lib/usage";

const record = (extra: Partial<UsageRecord> = {}): UsageRecord => ({
  step: "plan", model: "gpt-6.2-sol", inputTokens: 1000, outputTokens: 500, totalTokens: 1500, ...extra,
});

test("no verified price means no dollar amount", () => {
  assert.equal(costUsd(record()), null);
  assert.equal(totalCostUsd([record()]), null);
});

test("a verified price gives a cost, with cached input discounted", () => {
  const prices = { "gpt-6.2-sol": { input: 2, output: 10, cachedInput: 0.5 } };
  assert.equal(costUsd(record({ cachedTokens: 400 }), prices), (600 * 2 + 400 * 0.5 + 500 * 10) / 1_000_000);
});

test("the usage CSV has one row per call, blank shot id for project-wide calls and a blank cost without a price", () => {
  const session = { ...createSession("Wolf, the film"), usage: [record({ call: "outline", at: 0 }), record({ call: "scene", scene: 2, sceneId: "sc_x", at: 1700000000000 })] };
  const lines = usageCsv([session]).trimEnd().split("\r\n");
  assert.equal(lines[0], USAGE_CSV_HEADER.join(","));
  assert.equal(lines.length, 3);
  assert.ok(lines[1].startsWith(',"Wolf, the film",,,plan,outline,gpt-6.2-sol,1000,500,0,0,0,'));
  assert.ok(lines[2].includes(",sc_x,,plan,scene,"));
  assert.ok(lines[2].startsWith("2023-11-14T"));
  assert.ok(lines[2].endsWith(","));
});

test("CSV cells are quoted and cannot run as formulas", () => {
  assert.equal(csvCell('a "b"'), '"a ""b"""');
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell(-5), "-5");
});

test("a plan estimate grows with the story and a report estimate uses the project's own history", () => {
  const small = createSession("Short");
  const long = { ...createSession("Long"), source: { name: "s", kind: "txt" as const, characters: 40000, text: "x".repeat(40000) } };
  assert.ok(estimateTokens("plan", long).high > estimateTokens("plan", small).high);
  const withHistory = { ...small, usage: [record({ step: "engagement", totalTokens: 20000 }), record({ step: "engagement", totalTokens: 30000 })] };
  assert.deepEqual(estimateTokens("engagement", withHistory), { low: 20000, high: 30000 });
});

test("the estimate line reports the budget left and warns when an action may exceed it", () => {
  assert.match(estimateLine({ low: 10000, high: 40000 }, 100000, 80000), /20k left of your 100k-token budget, so this may go over/);
  assert.match(estimateLine({ low: 1000, high: 2000 }, 100000, 0), /100k left/);
  assert.match(estimateLine({ low: 1000, high: 2000 }, 1000, 5000), /over your 1k-token budget/);
});

test("project spend averages tokens per shot", () => {
  const session = { ...createSession("T"), usage: [record(), record()], plan: { title: "T", logline: "", intent: "", characters: [], locations: [], reviewNotes: [], scenes: [{ title: "A", shots: [] as never[] }] } };
  assert.equal(projectSpend(session).tokens, 3000);
  assert.equal(projectSpend(session).tokensPerShot, null);
});
