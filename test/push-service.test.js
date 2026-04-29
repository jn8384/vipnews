const test = require("node:test");
const assert = require("node:assert/strict");

test("push-service should build template data by mapping", () => {
  const { __testables } = require("../src/services/push-service");
  const data = __testables.buildSubscribeData({
    generatedAt: "2026-04-21T08:30:00.000Z",
    items: [{ title: "全球科技公司发布新产品并引发市场关注" }],
  });

  assert.ok(data.thing1?.value);
  assert.ok(data.thing2?.value.includes("1"));
  assert.ok(data.thing3?.value.length > 0);
  assert.ok(data.time4?.value.length > 0);
});
