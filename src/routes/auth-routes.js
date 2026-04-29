const express = require("express");
const { z } = require("zod");
const { getOrCreateUserByMiniappOpenId } = require("../services/user-service");
const { signAccessToken } = require("../services/auth-service");
const { code2Session } = require("../services/wechat-auth-service");

const router = express.Router();

const miniappLoginSchema = z.object({
  code: z.string().min(1),
  nickname: z.string().optional(),
  avatarUrl: z.string().optional(),
});

router.post("/miniapp-login", async (req, res) => {
  const parsed = miniappLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      code: 400,
      message: "参数错误",
      requestId: req.requestId,
      errors: parsed.error.issues,
    });
  }

  let wxSession;
  try {
    wxSession = await code2Session(parsed.data.code);
  } catch (err) {
    const message =
      err.message === "WECHAT_LOGIN_NOT_CONFIGURED"
        ? "微信登录未配置，请检查 WECHAT_MINIAPP_APP_ID/APP_SECRET"
        : `微信登录失败: ${err.message}`;
    return res.status(400).json({
      code: 400,
      message,
      requestId: req.requestId,
    });
  }

  const user = await getOrCreateUserByMiniappOpenId(wxSession.openId, {
    unionId: wxSession.unionId || undefined,
    nickname: parsed.data.nickname,
    avatarUrl: parsed.data.avatarUrl,
  });
  const accessToken = signAccessToken(user);

  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data: {
      accessToken,
      tokenType: "Bearer",
      expiresIn: "7d",
      user: {
        userId: user.userId,
        nickname: user.nickname,
        avatarUrl: user.avatarUrl,
        phoneNumber: user.phoneNumber,
      },
    },
  });
});

module.exports = router;
