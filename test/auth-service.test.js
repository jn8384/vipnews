const test = require("node:test");
const assert = require("node:assert/strict");

test("auth-service should sign and verify jwt", () => {
  const { signAccessToken, verifyAccessToken } = require("../src/services/auth-service");
  const token = signAccessToken({ userId: 12345 });
  const payload = verifyAccessToken(token);
  assert.equal(payload.sub, "12345");
});
