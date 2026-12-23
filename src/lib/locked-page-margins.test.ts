import { test } from "node:test";
import { strict as assert } from "node:assert";
import { parseLockedPageMargins } from "./locked-page-margins";

test("locked top, left and right margins restore exactly across sessions", () => {
  const margins = { top: 53.5, left: 17.25, right: 21 };
  assert.deepEqual(parseLockedPageMargins(JSON.stringify(margins)), margins);
});
test("no saved lock leaves existing defaults unchanged", () => {
  assert.equal(parseLockedPageMargins(null), null);
});
test("invalid stored margins do not override page defaults", () => {
  for (const value of ['{"top":-1,"left":12,"right":12}', '{"top":45}', 'broken']) {
    assert.equal(parseLockedPageMargins(value), null);
  }
});