function request({ path, method = "GET", data, header = {} }) {
  const app = getApp();
  const baseUrl = app.globalData.baseUrl;
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${baseUrl}${path}`,
      method,
      data,
      header: {
        "Content-Type": "application/json",
        ...header,
      },
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300 && res.data?.code === 0) {
          resolve(res.data);
          return;
        }
        reject(new Error(res.data?.message || "加载失败，请重试。。。"));
      },
      fail: () => reject(new Error("加载失败，请重试。。。")),
    });
  });
}

async function ensureAuthLogin() {
  let token = wx.getStorageSync("vipnews_token");
  if (token) return token;

  await new Promise((resolve, reject) => {
    wx.showModal({
      title: "登录授权",
      content: "使用此功能需要先授权登录，是否继续？",
      success: (res) => {
        if (res.confirm) resolve();
        else reject(new Error("用户取消授权登录"));
      },
      fail: () => reject(new Error("授权弹窗失败")),
    });
  });

  const loginRes = await wx.login();
  if (!loginRes.code) {
    throw new Error("wx.login 未返回 code");
  }
  const profile = await new Promise((resolve) => {
    wx.getUserProfile({
      desc: "用于完善账号信息",
      success: (res) => resolve(res.userInfo || {}),
      fail: () => resolve({}),
    });
  });

  const loginData = await request({
    path: "/api/v1/auth/miniapp-login",
    method: "POST",
    data: {
      code: loginRes.code,
      nickname: profile.nickName || profile.nickname,
      avatarUrl: profile.avatarUrl,
    },
  });

  token = loginData.data.accessToken;
  wx.setStorageSync("vipnews_token", token);
  return token;
}

async function requestWithAuth(options) {
  const token = await ensureAuthLogin();
  return request({
    ...options,
    header: {
      Authorization: `Bearer ${token}`,
      ...(options.header || {}),
    },
  });
}

module.exports = {
  request,
  requestWithAuth,
  ensureAuthLogin,
};
