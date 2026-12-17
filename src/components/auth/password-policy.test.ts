import assert from "node:assert/strict";
import test from "node:test";

import { isNewPasswordValid } from "./password-policy.ts";

test("accepts new passwords with at least 8 effective characters", () => {
  assert.equal(isNewPasswordValid("12345678"), true);
  assert.equal(isNewPasswordValid("aPasswordLongerThanEightCharacters"), true);
});

test("rejects empty or shorter-than-8 new passwords", () => {
  assert.equal(isNewPasswordValid(""), false);
  assert.equal(isNewPasswordValid("1234567"), false);
  assert.equal(isNewPasswordValid("       "), false);
});
