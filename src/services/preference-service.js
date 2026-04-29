const { query } = require("../db/mysql");

const DEFAULT_PREFERENCE = {
  categories: ["world", "tech"],
  language: "zh-CN",
  timezone: "Asia/Shanghai",
  pushTimes: ["08:00"],
  pushIntervalHours: 0,
  enabled: true,
};

function normalizePushTimes(rawPushTimes, rawPushTime) {
  let times = [];
  if (Array.isArray(rawPushTimes)) {
    times = rawPushTimes;
  } else if (typeof rawPushTimes === "string" && rawPushTimes.trim()) {
    try {
      const parsed = JSON.parse(rawPushTimes);
      times = Array.isArray(parsed) ? parsed : [];
    } catch (_err) {
      times = [];
    }
  }

  if (!times.length && rawPushTime) {
    times = [String(rawPushTime).slice(0, 5)];
  }

  const deduped = [...new Set(times.map((it) => String(it || "").slice(0, 5)).filter(Boolean))];
  return deduped.length ? deduped : [...DEFAULT_PREFERENCE.pushTimes];
}

function mapPreference(row) {
  const pushTimes = normalizePushTimes(row.push_times, row.push_time);
  return {
    userId: row.user_id,
    categories: Array.isArray(row.categories) ? row.categories : JSON.parse(row.categories),
    language: row.language,
    timezone: row.timezone,
    pushTimes,
    pushTime: pushTimes[0],
    pushIntervalHours: Number(row.push_interval_hours || 0),
    lastPushedAt: row.last_pushed_at || null,
    enabled: Boolean(row.enabled),
    updatedAt: row.updated_at,
  };
}

async function getPreference(userId) {
  try {
    const rows = await query("SELECT * FROM user_news_preference WHERE user_id = ? LIMIT 1", [userId]);
    if (rows.length > 0) return mapPreference(rows[0]);

    await query(
      `INSERT INTO user_news_preference (user_id, categories, language, timezone, push_times, push_time, push_interval_hours, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        JSON.stringify(DEFAULT_PREFERENCE.categories),
        DEFAULT_PREFERENCE.language,
        DEFAULT_PREFERENCE.timezone,
        JSON.stringify(DEFAULT_PREFERENCE.pushTimes),
        `${DEFAULT_PREFERENCE.pushTimes[0]}:00`,
        DEFAULT_PREFERENCE.pushIntervalHours,
        DEFAULT_PREFERENCE.enabled ? 1 : 0,
      ]
    );
    const createdRows = await query("SELECT * FROM user_news_preference WHERE user_id = ? LIMIT 1", [userId]);
    return mapPreference(createdRows[0]);
  } catch (err) {
    if (err?.code !== "ER_BAD_FIELD_ERROR") throw err;

    const rows = await query("SELECT * FROM user_news_preference WHERE user_id = ? LIMIT 1", [userId]);
    if (rows.length > 0) return mapPreference(rows[0]);

    await query(
      `INSERT INTO user_news_preference (user_id, categories, language, timezone, push_time, enabled)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId,
        JSON.stringify(DEFAULT_PREFERENCE.categories),
        DEFAULT_PREFERENCE.language,
        DEFAULT_PREFERENCE.timezone,
        `${DEFAULT_PREFERENCE.pushTimes[0]}:00`,
        DEFAULT_PREFERENCE.enabled ? 1 : 0,
      ]
    );
    const createdRows = await query("SELECT * FROM user_news_preference WHERE user_id = ? LIMIT 1", [userId]);
    return mapPreference(createdRows[0]);
  }
}

async function upsertPreference(userId, payload) {
  const normalizedTimes = normalizePushTimes(payload.pushTimes, payload.pushTime);
  const pushIntervalHours = Number(payload.pushIntervalHours || 0);

  try {
    await query(
      `INSERT INTO user_news_preference (user_id, categories, language, timezone, push_times, push_time, push_interval_hours, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         categories = VALUES(categories),
         language = VALUES(language),
         timezone = VALUES(timezone),
         push_times = VALUES(push_times),
         push_time = VALUES(push_time),
         push_interval_hours = VALUES(push_interval_hours),
         enabled = VALUES(enabled)`,
      [
        userId,
        JSON.stringify(payload.categories),
        payload.language,
        payload.timezone,
        JSON.stringify(normalizedTimes),
        `${normalizedTimes[0]}:00`,
        pushIntervalHours,
        payload.enabled ? 1 : 0,
      ]
    );
  } catch (err) {
    if (err?.code !== "ER_BAD_FIELD_ERROR") throw err;
    await query(
      `INSERT INTO user_news_preference (user_id, categories, language, timezone, push_time, enabled)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         categories = VALUES(categories),
         language = VALUES(language),
         timezone = VALUES(timezone),
         push_time = VALUES(push_time),
         enabled = VALUES(enabled)`,
      [
        userId,
        JSON.stringify(payload.categories),
        payload.language,
        payload.timezone,
        `${normalizedTimes[0]}:00`,
        payload.enabled ? 1 : 0,
      ]
    );
  }
  const rows = await query("SELECT * FROM user_news_preference WHERE user_id = ? LIMIT 1", [userId]);
  return mapPreference(rows[0]);
}

async function listEnabledPreferencesByPushTime(pushTime) {
  const rows = await query(
    `SELECT * FROM user_news_preference
     WHERE enabled = 1 AND TIME_FORMAT(push_time, '%H:%i') = ?`,
    [pushTime]
  );
  return rows.map(mapPreference);
}

function getLocalClockPartsByTimezone(timezone, now = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const map = Object.fromEntries(parts.filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
  return {
    localTime: `${map.hour}:${map.minute}`,
    localDate: `${map.year}-${map.month}-${map.day}`,
  };
}

async function listEnabledPreferencesForCurrentMinute(now = new Date()) {
  const rows = await query("SELECT * FROM user_news_preference WHERE enabled = 1");
  const result = [];

  for (const row of rows) {
    const pref = mapPreference(row);
    try {
      const local = getLocalClockPartsByTimezone(pref.timezone, now);
      const byFixedTimes = (pref.pushTimes || []).includes(local.localTime);
      const byInterval =
        Number(pref.pushIntervalHours || 0) > 0 &&
        pref.lastPushedAt &&
        now.getTime() - new Date(pref.lastPushedAt).getTime() >= Number(pref.pushIntervalHours) * 60 * 60 * 1000;
      if (byFixedTimes || byInterval) {
        result.push({
          ...pref,
          localDate: local.localDate,
        });
      }
    } catch (_err) {
      // 非法时区配置时跳过，避免影响调度主循环。
      continue;
    }
  }

  return result;
}

async function touchLastPushedAt(userId) {
  try {
    await query("UPDATE user_news_preference SET last_pushed_at = NOW() WHERE user_id = ?", [userId]);
  } catch (err) {
    // 兼容旧表结构，旧版无该字段时忽略更新。
    if (err?.code !== "ER_BAD_FIELD_ERROR") throw err;
  }
}

module.exports = {
  getPreference,
  upsertPreference,
  listEnabledPreferencesByPushTime,
  listEnabledPreferencesForCurrentMinute,
  touchLastPushedAt,
};
