const test = require("node:test");
const assert = require("node:assert/strict");

test("news-service should fallback to mock when openrouter fails", async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error("network error");
  };

  const { buildNewsByCategories } = require("../src/services/news-service");
  const items = await buildNewsByCategories(["tech", "world"]);

  assert.ok(Array.isArray(items));
  assert.ok(items.length > 0);
  assert.ok(items.every((it) => it.title && it.summary && it.sourceUrl));

  global.fetch = originalFetch;
});
