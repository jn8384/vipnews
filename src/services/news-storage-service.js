const crypto = require("crypto");
const { query } = require("../db/mysql");

function buildContentHash(item) {
  const raw = `${item.title}|${item.sourceName}|${item.sourceUrl}|${item.publishedAt}`;
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function toMySqlDateTime(input) {
  const date = input ? new Date(input) : new Date();
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const pad = (n) => String(n).padStart(2, "0");
  return `${validDate.getFullYear()}-${pad(validDate.getMonth() + 1)}-${pad(validDate.getDate())} ${pad(validDate.getHours())}:${pad(validDate.getMinutes())}:${pad(validDate.getSeconds())}`;
}

async function saveNewsItems(items) {
  for (const item of items) {
    const contentHash = buildContentHash(item);
    const publishedAt = toMySqlDateTime(item.publishedAt);
    await query(
      `INSERT INTO news_item
        (title, summary, source_name, source_url, category, region, language, published_at, provider, content_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        summary = VALUES(summary),
        category = VALUES(category),
        region = VALUES(region),
        language = VALUES(language),
        published_at = VALUES(published_at)`,
      [
        item.title,
        item.summary,
        item.sourceName,
        item.sourceUrl,
        item.category,
        item.region || "global",
        item.language || "zh-CN",
        publishedAt,
        item.provider || "openrouter",
        contentHash,
      ]
    );
  }
}

module.exports = {
  saveNewsItems,
};
