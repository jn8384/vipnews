const { wechat } = require("../config");

function ensureWechatLoginConfig() {
  if (!wechat.appId || !wechat.appSecret) {
    throw new Error("WECHAT_LOGIN_NOT_CONFIGURED");
  }
}

async function code2Session(code) {
  ensureWechatLoginConfig();
  const url =
    "https://api.weixin.qq.com/sns/jscode2session" +
    `?appid=${encodeURIComponent(wechat.appId)}` +
    `&secret=${encodeURIComponent(wechat.appSecret)}` +
    `&js_code=${encodeURIComponent(code)}` +
    "&grant_type=authorization_code";

  const resp = await fetch(url);
  const data = await resp.json();
  if (!resp.ok || data.errcode) {
    throw new Error(data.errmsg || "WECHAT_CODE2SESSION_FAILED");
  }

  return {
    openId: data.openid,
    unionId: data.unionid || null,
    sessionKey: data.session_key,
  };
}

module.exports = {
  code2Session,
};
