# VIPNews Miniapp MVP

当前版本仅支持微信小程序（miniapp）。

## 运行

1. 安装依赖

```bash
npm install
```

2. 启动服务

```bash
npm run dev
```

默认端口 `3000`，健康检查：`GET /health`。

## 环境变量

复制 `.env.example` 为 `.env` 并填写微信小程序参数：

- `WECHAT_MINIAPP_APP_ID`
- `WECHAT_MINIAPP_APP_SECRET`
- `WECHAT_MINIAPP_TEMPLATE_ID`
- `WECHAT_MINIAPP_PAGE`
- `WECHAT_MINIAPP_STATE`
- `WECHAT_MINIAPP_LANG`
- `WECHAT_MINIAPP_TEMPLATE_DATA_MAPPING`（订阅模板字段映射，JSON）
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `MYSQL_HOST`
- `MYSQL_PORT`
- `MYSQL_USER`
- `MYSQL_PASSWORD`
- `MYSQL_DATABASE`
- `MYSQL_CONNECTION_LIMIT`
- `OPENROUTER_API_KEY`
- `OPENROUTER_MODEL`
- `OPENROUTER_BASE_URL`
- `OPENROUTER_SITE_URL`
- `OPENROUTER_APP_NAME`

启动前请先执行 `sql/init_news_push.sql` 初始化数据库结构。
配置 `OPENROUTER_API_KEY` 后，新闻摘要会优先走 OpenRouter；失败时自动降级到 mock 内容。
定时推送按用户 `timezone` 精确匹配用户本地 `pushTime`（而非服务器时区）。

`WECHAT_MINIAPP_TEMPLATE_DATA_MAPPING` 支持变量：
- `{count}`：摘要条数
- `{firstTitle}`：第一条新闻标题（截断）
- `{generatedAt}`：生成时间

## 鉴权方式（JWT）

1. 先调用登录接口：

`POST /api/v1/auth/miniapp-login`

示例请求体：

```json
{
  "code": "wx.login()返回的code",
  "nickname": "可选昵称",
  "avatarUrl": "可选头像URL"
}
```

2. 从返回中获取 `accessToken`，后续业务接口带上请求头：

`Authorization: Bearer <accessToken>`

## 已实现接口

- `POST /api/v1/auth/miniapp-login`
- `GET /api/v1/news/preferences`
- `PUT /api/v1/news/preferences`
- `GET /api/v1/news/daily-digest?date=YYYY-MM-DD`
- `POST /api/v1/push/register-device`（仅 `platform=miniapp`）
- `POST /api/v1/push/unregister-device`（仅 `platform=miniapp`）
- `GET /api/v1/push/subscribe-config`（获取订阅模板配置）
- `POST /api/v1/push/send-now`（立即触发一次小程序订阅消息发送）

## 小程序联调说明

- 首页已内置联调按钮：登录、读取偏好、读取日报
- 默认后端地址为 `http://127.0.0.1:3000`
- 在开发者工具中请关闭“校验合法域名/HTTPS证书”（仅开发阶段）
