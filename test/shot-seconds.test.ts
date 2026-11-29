import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_SHOT_SECONDS, parseShotSeconds, sanitizeSecondsInput } from "../src/lib/shot-seconds.ts";

test("only numbers of 1 or more are accepted as a shot length", () => {
  assert.equal(parseShotSeconds("6"), 6);
  assert.equal(parseShotSeconds("2.5"), 2.5);
  assert.equal(parseShotSeconds("1"), 1);
  for (const bad of ["", "0", "0.5", "-3", "abc", "6abc", "1e2", " ", ".", "3.", String(MAX_SHOT_SECONDS + 1)]) {
    assert.equal(parseShotSeconds(bad), null, bad);
  }
});

test("typing keeps only digits and one decimal point", () => {
  assert.equal(sanitizeSecondsInput("6a"), "6");
  assert.equal(sanitizeSecondsInput("-3"), "3");
  assert.equal(sanitizeSecondsInput("2.5.1"), "2.51");
  assert.equal(sanitizeSecondsInput("1e2"), "12");
  assert.equal(sanitizeSecondsInput(""), "");
});
