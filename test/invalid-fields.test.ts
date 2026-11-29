import assert from "node:assert/strict";
import test from "node:test";
import { exportBlock } from "../src/lib/use-invalid-fields";

test("export is allowed when no field is invalid", () => {
  assert.equal(exportBlock([]), null);
});

test("export is blocked by the first invalid field and names its shot", () => {
  assert.deepEqual(
    exportBlock([
      { id: "f1", name: "S01_SH08" },
      { id: "f2", name: "S02_SH01" },
    ]),
    { fieldId: "f1", message: "Enter a length for S01_SH08 (1 or more) before you download." },
  );
});
