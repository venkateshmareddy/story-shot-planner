import assert from "node:assert/strict";
import test from "node:test";
import { suggestTitle, UNTITLED_PROJECT } from "../src/lib/title-suggestion";

test("a short first line that reads like a title is kept", () => {
  assert.equal(suggestTitle("the boy who cried wolf\n\nOnce there was a boy."), "The boy who cried wolf");
});

test("a long first sentence becomes its first few words", () => {
  assert.equal(
    suggestTitle("A lighthouse keeper discovers that the light is keeping something in. Nobody believes her."),
    "A lighthouse keeper discovers that the",
  );
});

test("falls back to the file name, then to Untitled project", () => {
  assert.equal(suggestTitle("   ", "wolf_story-final.pdf"), "Wolf story final");
  assert.equal(suggestTitle("", ""), UNTITLED_PROJECT);
});
