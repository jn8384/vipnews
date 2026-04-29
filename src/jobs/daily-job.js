const cron = require("node-cron");
const { generateDigestIfNeeded, getDigestById } = require("../services/digest-service");
const { listEnabledPreferencesForCurrentMinute, touchLastPushedAt } = require("../services/preference-service");
const { sendMiniappDigest } = require("../services/push-service");
const {
  ensurePushTask,
  fetchDueTasks,
  markTaskProcessing,
  markTaskSuccess,
  markTaskFailed,
  createPushLog,
} = require("../services/push-task-service");

function startDailyDigestJob() {
  // 每分钟扫描启用偏好，生成摘要并入推送任务。
  cron.schedule("* * * * *", async () => {
    const now = new Date();
    const activePrefs = await listEnabledPreferencesForCurrentMinute(now);
    for (const pref of activePrefs) {
      const digest = await generateDigestIfNeeded(pref.userId, pref.localDate);
      await ensurePushTask(pref.userId, digest.id, "miniapp");
    }
  });

  // 每分钟消费一次待发送任务，失败自动重试。
  cron.schedule("15 * * * * *", async () => {
    const dueTasks = await fetchDueTasks(100);
    for (const task of dueTasks) {
      await markTaskProcessing(task.id);
      const digest = await getDigestById(task.digestId);
      if (!digest) {
        await createPushLog(task.id, task.userId, task.platform, "wechat", false, "DIGEST_NOT_FOUND", "digest not found");
        await markTaskFailed({
          ...task,
          lastErrorCode: "DIGEST_NOT_FOUND",
          lastErrorMessage: "digest not found",
        });
        continue;
      }

      const result = await sendMiniappDigest(task.userId, digest);
      await createPushLog(
        task.id,
        task.userId,
        task.platform,
        "wechat",
        result.success,
        result.reason || "OK",
        result.error || null,
        { digestId: digest.id },
        result
      );
      if (result.success) {
        await markTaskSuccess(task.id);
        await touchLastPushedAt(task.userId);
      } else {
        await markTaskFailed({
          ...task,
          lastErrorCode: result.reason || "SEND_FAILED",
          lastErrorMessage: result.error || "send failed",
        });
      }
    }
  });
}

module.exports = {
  startDailyDigestJob,
};
