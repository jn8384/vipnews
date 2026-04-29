const { getUserById } = require("../services/user-service");
const { verifyAccessToken } = require("../services/auth-service");

async function miniappAuth(req, res, next) {
  const authHeader = req.header("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      code: 401,
      message: "缺少或非法 Authorization 头",
      requestId: req.requestId,
    });
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return res.status(401).json({
      code: 401,
      message: "token 不能为空",
      requestId: req.requestId,
    });
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (_err) {
    return res.status(401).json({
      code: 401,
      message: "token 无效或已过期",
      requestId: req.requestId,
    });
  }

  const userId = Number(payload.sub);
  const user = await getUserById(userId);
  if (!user) {
    return res.status(401).json({
      code: 401,
      message: "用户不存在",
      requestId: req.requestId,
    });
  }

  req.user = user;
  next();
}

module.exports = {
  miniappAuth,
};
