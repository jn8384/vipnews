const express = require("express");
const { z } = require("zod");
const { getUserById, updateUserProfile } = require("../services/user-service");
const { wechat } = require("../config");

const router = express.Router();

const updateProfileSchema = z.object({
  nickname: z.string().min(1).optional(),
  avatarUrl: z.string().optional(),
  phoneNumber: z.string().min(6).max(32).optional(),
});
const phoneCodeSchema = z.object({
  code: z.string().min(1),
});

let tokenCache = {
  value: null,
  expiresAt: 0,
};

async function getWechatAccessToken() {
  if (!wechat.appId || !wechat.appSecret) {
    throw new Error("WECHAT_NOT_CONFIGURED");
  }
  const now = Date.now();
  if (tokenCache.value && tokenCache.expiresAt > now + 60 * 1000) {
    return tokenCache.value;
  }

  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(
    wechat.appId
  )}&secret=${encodeURIComponent(wechat.appSecret)}`;
  const resp = await fetch(url);
  const data = await resp.json();
  if (!resp.ok || data.errcode) {
    throw new Error(data.errmsg || "WECHAT_TOKEN_FAILED");
  }
  tokenCache = {
    value: data.access_token,
    expiresAt: now + Number(data.expires_in || 7200) * 1000,
  };
  return tokenCache.value;
}

router.get("/profile", async (req, res) => {
  const user = await getUserById(req.user.userId);
  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data: user,
  });
});

router.put("/profile", async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      code: 400,
      message: "参数错误",
      requestId: req.requestId,
      errors: parsed.error.issues,
    });
  }
  const user = await updateUserProfile(req.user.userId, parsed.data);
  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data: user,
  });
});

router.post("/phone-number", async (req, res) => {
  const parsed = phoneCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      code: 400,
      message: "参数错误",
      requestId: req.requestId,
      errors: parsed.error.issues,
    });
  }
  try {
    const accessToken = await getWechatAccessToken();
    const url = `https://api.weixin.qq.com/wxa/business/getuserphonenumber?access_token=${encodeURIComponent(accessToken)}`;
    const wxResp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: parsed.data.code }),
    });
    const wxData = await wxResp.json();
    if (!wxResp.ok || wxData.errcode) {
      return res.status(400).json({
        code: 400,
        message: `获取手机号失败: ${wxData.errmsg || "unknown error"}`,
        requestId: req.requestId,
      });
    }
    const phoneNumber = wxData.phone_info?.phoneNumber || "";
    const user = await updateUserProfile(req.user.userId, { phoneNumber });
    return res.json({
      code: 0,
      message: "success",
      requestId: req.requestId,
      data: user,
    });
  } catch (err) {
    return res.status(500).json({
      code: 500,
      message: err.message || "获取手机号失败",
      requestId: req.requestId,
    });
  }
});

module.exports = router;
