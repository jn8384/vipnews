# 每日全球新闻智能推送 TDD v1.0

## 1. 目标与范围
本文档定义「每日全球新闻智能推送」的技术实现方案，覆盖偏好存储、内容聚合、定时调度、多端推送、监控与容灾。

## 2. 总体架构
系统拆分为以下服务模块：
- API Gateway：鉴权、路由、限流
- Preference Service：用户偏好读写
- News Aggregation Service：新闻抓取/生成、标准化、去重、排序
- Scheduler Service：按用户时区触发任务
- Push Service：统一推送网关（当前仅小程序）
- Admin & Metrics：运营统计和日志审计

## 3. 架构流转
1. 客户端提交偏好到 Preference Service
2. Scheduler 定时扫描启用用户并投递生成任务
3. Aggregation 拉取 LLM/Openclaw 数据并生成用户 Digest
4. Push Service 读取 Digest，按平台分发
5. Push Log 落库并上报指标

## 4. 服务设计
## 4.1 Preference Service
职责：
- 维护用户新闻偏好（分类、语言、时间、时区、开关）
- 提供查询与更新接口

约束：
- 分类至少 1 项
- 推送时间格式 HH:mm
- 时区需为 IANA 标准（如 Asia/Shanghai）

## 4.2 News Aggregation Service
职责：
- 多来源聚合（LLM Provider、Openclaw Provider）
- 标准化为统一结构
- 去重与排序
- 写入 `news_item` 与 `daily_user_digest`

关键实现：
- Provider 抽象接口
- 熔断降级：主来源异常时切换备来源
- 幂等生成：同用户同天重复请求返回同一 Digest

## 4.3 Scheduler Service
职责：
- 每分钟执行扫描任务
- 基于用户时区判断是否触发
- 生成任务投递到队列（推荐 Redis Stream / RabbitMQ / Kafka）

关键实现：
- 分片：按 user_id hash 分片
- 锁机制：避免并发重复触发（Redis 分布式锁）
- 失败重试：指数退避（1m/5m/15m）

## 4.4 Push Service
职责：
- 统一封装平台推送能力
- 处理设备 token 生命周期
- 发送日志与失败重试

通道：
- 小程序：订阅消息（当前版本）

## 5. 数据模型（逻辑）
核心表：
- user_news_preference
- news_item
- daily_user_digest
- push_device
- push_task
- push_log

说明：
- `daily_user_digest` 通过 `(user_id, digest_date)` 做唯一约束
- `news_item.content_hash` 做唯一约束防止重复入库

## 6. 接口契约要点
- 所有接口统一响应结构：`{ code, message, data, requestId }`
- 鉴权：Bearer Token
- 幂等写操作：建议支持 `Idempotency-Key`（可选）

## 7. 任务与状态机
`push_task.status`：
- PENDING
- PROCESSING
- SUCCESS
- FAILED
- DEAD（超过最大重试）

任务流：
1. 创建 PENDING
2. 消费变为 PROCESSING
3. 成功写 SUCCESS
4. 失败写 FAILED 并重试
5. 达到上限写 DEAD 并告警

## 8. 可观测性
指标（Prometheus）：
- `digest_generate_total`
- `digest_generate_failed_total`
- `push_send_total{platform}`
- `push_send_failed_total{platform,reason}`
- `push_click_total{platform}`

日志：
- 全链路 requestId
- Provider 返回码
- 通道返回码
- 重试次数与失败原因

告警：
- 15 分钟失败率 > 阈值
- 队列积压 > 阈值
- 关键任务无执行心跳

## 9. 安全与合规
- device_token 加密存储
- 传输全程 HTTPS
- 用户可随时退订推送
- 遵循各平台消息触达规范与频控规则

## 10. 性能与容量预估
- 日活 10w，推送开启率 40%，每日推送用户约 4w
- 单用户 1 条摘要推送，峰值按时区集中放大 3-5 倍估算
- 推送任务消费需支持水平扩容

## 11. 异常处理策略
- Provider 超时：快速失败 + 备来源降级
- 消息通道失败：重试 + 更换次级通道
- 数据库写失败：事务回滚 + 任务重入
- 重复触发：唯一键 + 幂等锁双重保障

## 12. 发布与回滚
- 灰度发布：按用户比例（5% -> 20% -> 50% -> 100%）
- 开关控制：
  - 全局推送开关
  - Provider 开关
  - 平台通道开关
- 回滚策略：关闭调度 + 停止新增任务 + 保留消费清理

## 13. 测试计划
- 单元测试：偏好校验、去重排序、状态机
- 集成测试：Provider 对接、队列消费、通道发送
- 压测：定时触发峰值 + 队列吞吐
- 端到端：偏好设置 -> 定时推送 -> 点击落地全链路
