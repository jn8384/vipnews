const { query } = require("../db/mysql");
const { getPreference } = require("./preference-service");
const { buildNewsByCategories } = require("./news-service");
const { saveNewsItems } = require("./news-storage-service");

function getDigestDateString(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function mapDigest(row) {
  return {
    id: row.id,
    userId: row.user_id,
    date: row.digest_date,
    generatedAt: row.created_at,
    items: Array.isArray(row.items) ? row.items : JSON.parse(row.items),
  };
}

async function getDigest(userId, date) {
  const rows = await query(
    `SELECT * FROM daily_user_digest
     WHERE user_id = ? AND digest_date = ?
     LIMIT 1`,
    [userId, date]
  );
  return rows.length > 0 ? mapDigest(rows[0]) : null;
}

async function getDigestById(digestId) {
  const rows = await query("SELECT * FROM daily_user_digest WHERE id = ? LIMIT 1", [digestId]);
  return rows.length > 0 ? mapDigest(rows[0]) : null;
}

async function updateDigestItems(userId, date, items) {
  await query(
    `UPDATE daily_user_digest
     SET items = ?, updated_at = CURRENT_TIMESTAMP
     WHERE user_id = ? AND digest_date = ?`,
    [JSON.stringify(items), userId, date]
  );
}

async function generateDigestIfNeeded(userId, date = getDigestDateString()) {
  const exists = await getDigest(userId, date);
  if (exists) return exists;

  const preference = await getPreference(userId);
  const items = [];
  for (const category of preference.categories || []) {
    const part = await buildNewsByCategories([category], 10);
    const normalized = (part || []).map((it) => ({ ...it, category }));
    items.push(...normalized);
  }
  await saveNewsItems(items);
  await query(
    `INSERT INTO daily_user_digest (user_id, digest_date, items, source_strategy)
     VALUES (?, ?, ?, 'hybrid')
     ON DUPLICATE KEY UPDATE
       items = VALUES(items),
       source_strategy = VALUES(source_strategy)`,
    [userId, date, JSON.stringify(items)]
  );
  return getDigest(userId, date);
}

async function regenerateDigest(userId, date = getDigestDateString()) {
  await query("DELETE FROM daily_user_digest WHERE user_id = ? AND digest_date = ?", [userId, date]);
  return generateDigestIfNeeded(userId, date);
}

module.exports = {
  getDigest,
  getDigestById,
  updateDigestItems,
  generateDigestIfNeeded,
  regenerateDigest,
  getDigestDateString,
};
