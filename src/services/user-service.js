const { query } = require("../db/mysql");

function mapUser(row) {
  if (!row) return null;
  return {
    userId: row.user_id,
    status: row.status,
    nickname: row.nickname,
    avatarUrl: row.avatar_url,
    phoneNumber: row.phone_number,
    language: row.language,
    timezone: row.timezone,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getOrCreateUserByMiniappOpenId(openId, profile = {}) {
  const bindingRows = await query(
    `SELECT user_id
     FROM user_account_binding
     WHERE platform = 'miniapp' AND provider = 'wechat' AND provider_user_id = ?
     LIMIT 1`,
    [openId]
  );

  if (bindingRows.length > 0) {
    if (profile.nickname || profile.avatarUrl || profile.phoneNumber) {
      await query(
        `UPDATE app_user
         SET nickname = COALESCE(?, nickname),
             avatar_url = COALESCE(?, avatar_url),
             phone_number = COALESCE(?, phone_number)
         WHERE user_id = ?`,
        [profile.nickname || null, profile.avatarUrl || null, profile.phoneNumber || null, bindingRows[0].user_id]
      );
    }
    const userRows = await query("SELECT * FROM app_user WHERE user_id = ? LIMIT 1", [bindingRows[0].user_id]);
    return mapUser(userRows[0]);
  }

  const insertUserResult = await query(
    `INSERT INTO app_user (status, nickname, avatar_url, phone_number, language, timezone)
     VALUES ('ACTIVE', ?, ?, ?, 'zh-CN', 'Asia/Shanghai')`,
    [profile.nickname || null, profile.avatarUrl || null, profile.phoneNumber || null]
  );
  const userId = insertUserResult.insertId;

  await query(
    `INSERT INTO user_account_binding
      (user_id, platform, provider, provider_user_id, union_id, open_id, is_primary)
     VALUES (?, 'miniapp', 'wechat', ?, ?, ?, 1)`,
    [userId, openId, profile.unionId || null, openId]
  );

  const userRows = await query("SELECT * FROM app_user WHERE user_id = ? LIMIT 1", [userId]);
  return mapUser(userRows[0]);
}

async function getUserById(userId) {
  const rows = await query("SELECT * FROM app_user WHERE user_id = ? LIMIT 1", [userId]);
  return mapUser(rows[0]);
}

async function getMiniappOpenIdByUserId(userId) {
  const rows = await query(
    `SELECT open_id
     FROM user_account_binding
     WHERE user_id = ? AND platform = 'miniapp' AND provider = 'wechat'
     LIMIT 1`,
    [userId]
  );
  return rows.length > 0 ? rows[0].open_id : null;
}

async function updateUserProfile(userId, payload) {
  await query(
    `UPDATE app_user
     SET nickname = COALESCE(?, nickname),
         avatar_url = COALESCE(?, avatar_url),
         phone_number = COALESCE(?, phone_number)
     WHERE user_id = ?`,
    [payload.nickname || null, payload.avatarUrl || null, payload.phoneNumber || null, userId]
  );
  return getUserById(userId);
}

module.exports = {
  getOrCreateUserByMiniappOpenId,
  getUserById,
  getMiniappOpenIdByUserId,
  updateUserProfile,
};
