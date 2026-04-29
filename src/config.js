const dotenv = require("dotenv");

dotenv.config();

function parseJsonEnv(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch (_err) {
    return fallback;
  }
}

module.exports = {
  port: Number(process.env.PORT || 3000),
  env: process.env.NODE_ENV || "development",
  wechat: {
    appId: process.env.WECHAT_MINIAPP_APP_ID || "",
    appSecret: process.env.WECHAT_MINIAPP_APP_SECRET || "",
    templateId: process.env.WECHAT_MINIAPP_TEMPLATE_ID || "",
    page: process.env.WECHAT_MINIAPP_PAGE || "pages/news/index",
    miniprogramState: process.env.WECHAT_MINIAPP_STATE || "formal",
    lang: process.env.WECHAT_MINIAPP_LANG || "zh_CN",
    templateDataMapping: parseJsonEnv(process.env.WECHAT_MINIAPP_TEMPLATE_DATA_MAPPING, {
      thing1: "你关注的全球新闻已更新",
      thing2: "{count} 条新闻摘要",
      thing3: "{firstTitle}",
      time4: "{generatedAt}",
    }),
  },
  jwt: {
    secret: process.env.JWT_SECRET || "replace-me-in-prod",
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  },
  mysql: {
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "vipnews",
    connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT || 10),
  },
  openrouter: {
    apiKey: process.env.OPENROUTER_API_KEY || "",
    model: process.env.OPENROUTER_MODEL || "openai/gpt-4.1-mini",
    models: (process.env.OPENROUTER_MODELS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    baseUrl: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
    siteUrl: process.env.OPENROUTER_SITE_URL || "",
    appName: process.env.OPENROUTER_APP_NAME || "vipnews-miniapp",
  },
};
