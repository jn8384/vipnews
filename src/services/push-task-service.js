const { query } = require("../db/mysql");

function mapTask(row) {
  return {
    id: row.id,
    userId: row.user_id,
    digestId: row.digest_id,
    platform: row.platform,
    status: row.status,
    retryCount: row.retry_count,
    maxRetry: row.max_retry,
    nextRetryAt: row.next_retry_at,
    scheduledAt: row.scheduled_at,
    lastErrorCode: row.last_error_code,
    lastErrorMessage: row.last_error_message,
  };
}

async function ensurePushTask(userId, digestId, platform = "miniapp") {
  const exists = await query(
    `SELECT * FROM push_task
     WHERE user_id = ? AND digest_id = ? AND platform = ? AND status IN ('PENDING','PROCESSING','SUCCESS')
     LIMIT 1`,
    [userId, digestId, platform]
  );
  if (exists.length > 0) return mapTask(exists[0]);

  const result = await query(
    `INSERT INTO push_task (user_id, digest_id, platform, status, scheduled_at)
     VALUES (?, ?, ?, 'PENDING', NOW())`,
    [userId, digestId, platform]
  );
  const rows = await query("SELECT * FROM push_task WHERE id = ? LIMIT 1", [result.insertId]);
  return mapTask(rows[0]);
}

async function fetchDueTasks(limit = 50) {
  const rows = await query(
    `SELECT * FROM push_task
     WHERE status IN ('PENDING','FAILED')
       AND (next_retry_at IS NULL OR next_retry_at <= NOW())
     ORDER BY id ASC
     LIMIT ${Number(limit) || 50}`
  );
  return rows.map(mapTask);
}

async function markTaskProcessing(taskId) {
  await query("UPDATE push_task SET status = 'PROCESSING' WHERE id = ?", [taskId]);
}

async function markTaskSuccess(taskId) {
  await query("UPDATE push_task SET status = 'SUCCESS', last_error_code = NULL, last_error_message = NULL WHERE id = ?", [taskId]);
}

async function markTaskFailed(task) {
  const nextRetryCount = task.retryCount + 1;
  const shouldDead = nextRetryCount >= task.maxRetry;
  const nextRetryMinutes = Math.min(15, Math.max(1, 2 ** task.retryCount));
  await query(
    `UPDATE push_task
     SET status = ?,
         retry_count = ?,
         next_retry_at = CASE WHEN ? = 'FAILED' THEN DATE_ADD(NOW(), INTERVAL ? MINUTE) ELSE NULL END,
         last_error_code = ?,
         last_error_message = ?
     WHERE id = ?`,
    [
      shouldDead ? "DEAD" : "FAILED",
      nextRetryCount,
      shouldDead ? "DEAD" : "FAILED",
      nextRetryMinutes,
      task.lastErrorCode || "SEND_FAILED",
      task.lastErrorMessage || "push send failed",
      task.id,
    ]
  );
}

async function createPushLog(taskId, userId, platform, provider, success, responseCode, errorMessage, requestPayload, responsePayload) {
  await query(
    `INSERT INTO push_log
      (task_id, user_id, platform, provider, request_payload, response_payload, response_code, success, error_message)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      taskId,
      userId,
      platform,
      provider,
      requestPayload ? JSON.stringify(requestPayload) : null,
      responsePayload ? JSON.stringify(responsePayload) : null,
      responseCode || null,
      success ? 1 : 0,
      errorMessage || null,
    ]
  );
}

module.exports = {
  ensurePushTask,
  fetchDueTasks,
  markTaskProcessing,
  markTaskSuccess,
  markTaskFailed,
  createPushLog,
};
