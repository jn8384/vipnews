const express = require("express");
const { z } = require("zod");
const { registerMiniappDevice, unregisterMiniappDevice } = require("../services/device-service");
const { generateDigestIfNeeded, getDigestDateString } = require("../services/digest-service");
const { sendMiniappDigest } = require("../services/push-service");
const { wechat } = require("../config");

const router = express.Router();

const registerSchema = z.object({
  platform: z.literal("miniapp"),
  deviceToken: z.string().min(1),
  appVersion: z.string().optional(),
  osVersion: z.string().optional(),
});

const unregisterSchema = z.object({
  platform: z.literal("miniapp"),
  deviceToken: z.string().min(1),
});

router.get("/subscribe-config", async (req, res) => {
  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data: {
      templateId: wechat.templateId || "",
      page: wechat.page || "pages/messages/index",
      configured: Boolean(wechat.templateId),
    },
  });
});

router.post("/register-device", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      code: 400,
      message: "参数错误，仅支持 miniapp",
      requestId: req.requestId,
      errors: parsed.error.issues,
    });
  }

  const row = await registerMiniappDevice(
    req.user.userId,
    parsed.data.deviceToken,
    parsed.data.appVersion,
    parsed.data.osVersion
  );

  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data: row,
  });
});

router.post("/unregister-device", async (req, res) => {
  const parsed = unregisterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      code: 400,
      message: "参数错误，仅支持 miniapp",
      requestId: req.requestId,
      errors: parsed.error.issues,
    });
  }

  const ok = await unregisterMiniappDevice(req.user.userId, parsed.data.deviceToken);
  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data: { success: ok },
  });
});

router.post("/send-now", async (req, res) => {
  const date = getDigestDateString();
  const digest = await generateDigestIfNeeded(req.user.userId, date);
  const result = await sendMiniappDigest(req.user.userId, digest);
  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data: result,
  });
});

module.exports = router;
