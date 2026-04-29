const crypto = require("crypto");
const { query } = require("../db/mysql");

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function registerMiniappDevice(userId, deviceToken, appVersion, osVersion) {
  const tokenHash = hashToken(deviceToken);
  await query(
    `INSERT INTO push_device (user_id, platform, device_token, token_hash, status, app_version, os_version)
     VALUES (?, 'miniapp', ?, ?, 'ACTIVE', ?, ?)
     ON DUPLICATE KEY UPDATE
       user_id = VALUES(user_id),
       device_token = VALUES(device_token),
       status = 'ACTIVE',
       app_version = COALESCE(VALUES(app_version), app_version),
       os_version = COALESCE(VALUES(os_version), os_version)`,
    [userId, deviceToken, tokenHash, appVersion || null, osVersion || null]
  );
  const rows = await query("SELECT * FROM push_device WHERE platform = 'miniapp' AND token_hash = ? LIMIT 1", [tokenHash]);
  const row = rows[0];
  return {
    id: row.id,
    userId: row.user_id,
    platform: row.platform,
    deviceToken: row.device_token,
    tokenHash: row.token_hash,
    status: row.status,
    appVersion: row.app_version,
    osVersion: row.os_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function unregisterMiniappDevice(userId, deviceToken) {
  const tokenHash = hashToken(deviceToken);
  const result = await query(
    `UPDATE push_device
     SET status = 'INACTIVE'
     WHERE user_id = ? AND platform = 'miniapp' AND token_hash = ?`,
    [userId, tokenHash]
  );
  return result.affectedRows > 0;
}

async function listActiveMiniappDevices(userId) {
  const rows = await query(
    `SELECT * FROM push_device
     WHERE user_id = ? AND platform = 'miniapp' AND status = 'ACTIVE'`,
    [userId]
  );
  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    platform: row.platform,
    deviceToken: row.device_token,
    tokenHash: row.token_hash,
    status: row.status,
    appVersion: row.app_version,
    osVersion: row.os_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

module.exports = {
  registerMiniappDevice,
  unregisterMiniappDevice,
  listActiveMiniappDevices,
};
