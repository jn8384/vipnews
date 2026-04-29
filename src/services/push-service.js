const { listActiveMiniappDevices } = require("./device-service");
const { getMiniappOpenIdByUserId } = require("./user-service");
const { wechat } = require("../config");

let tokenCache = {
  value: null,
  expiresAt: 0,
};

function isWechatConfigured() {
  return Boolean(wechat.appId && wechat.appSecret && wechat.templateId);
}

async function getWechatAccessToken() {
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
    throw new Error(`获取微信access_token失败: ${data.errmsg || resp.statusText}`);
  }

  const expiresIn = Number(data.expires_in || 7200);
  tokenCache = {
    value: data.access_token,
    expiresAt: now + expiresIn * 1000,
  };
  return tokenCache.value;
}

function buildSubscribeData(digest) {
  const first = digest.items[0];
  const generatedAt = new Date(digest.generatedAt || Date.now());
  const generatedAtText = generatedAt.toISOString().slice(0, 16).replace("T", " ");
  const vars = {
    count: String(digest.items.length),
    firstTitle: first ? first.title.slice(0, 20) : "点击查看详情",
    generatedAt: generatedAtText,
  };
  const mapping = wechat.templateDataMapping || {};
  const data = {};
  for (const [fieldKey, template] of Object.entries(mapping)) {
    const finalText = String(template).replace(/\{(\w+)\}/g, (_, name) => (vars[name] != null ? vars[name] : ""));
    data[fieldKey] = { value: finalText };
  }
  return data;
}

async function sendWechatSubscribeMessage(openId, digest) {
  const accessToken = await getWechatAccessToken();
  const url = `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${encodeURIComponent(accessToken)}`;

  const payload = {
    touser: openId,
    template_id: wechat.templateId,
    page: wechat.page,
    miniprogram_state: wechat.miniprogramState,
    lang: wechat.lang,
    data: buildSubscribeData(digest),
  };

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await resp.json();

  if (!resp.ok || result.errcode) {
    throw new Error(`微信发送失败: ${result.errmsg || resp.statusText}`);
  }
}

async function sendMiniappDigest(userId, digest) {
  const devices = await listActiveMiniappDevices(userId);
  if (devices.length === 0) {
    return {
      success: false,
      reason: "NO_ACTIVE_DEVICE",
      sent: 0,
    };
  }

  const openId = await getMiniappOpenIdByUserId(userId);
  if (!openId) {
    return {
      success: false,
      reason: "NO_OPEN_ID_BINDING",
      sent: 0,
    };
  }

  if (!isWechatConfigured()) {
    return {
      success: false,
      reason: "WECHAT_NOT_CONFIGURED",
      sent: 0,
    };
  }

  try {
    await sendWechatSubscribeMessage(openId, digest);
  } catch (err) {
    return {
      success: false,
      reason: "WECHAT_SEND_FAILED",
      sent: 0,
      error: err.message,
    };
  }

  return {
    success: true,
    reason: null,
    sent: 1,
  };
}

module.exports = {
  sendMiniappDigest,
  __testables: {
    buildSubscribeData,
  },
};
