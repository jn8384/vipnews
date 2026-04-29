-- 每日全球新闻智能推送 - 初始化建表 SQL（MySQL 8.0）

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS app_user (
  user_id             BIGINT       NOT NULL AUTO_INCREMENT,
  status              VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE',
  nickname            VARCHAR(64)  DEFAULT NULL,
  avatar_url          VARCHAR(1024) DEFAULT NULL,
  phone_number        VARCHAR(32)  DEFAULT NULL,
  language            VARCHAR(16)  NOT NULL DEFAULT 'zh-CN',
  timezone            VARCHAR(64)  NOT NULL DEFAULT 'Asia/Shanghai',
  created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  KEY idx_app_user_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='统一用户主表';

CREATE TABLE IF NOT EXISTS user_account_binding (
  id                  BIGINT       NOT NULL AUTO_INCREMENT,
  user_id             BIGINT       NOT NULL,
  platform            VARCHAR(16)  NOT NULL COMMENT 'miniapp/android/ios',
  provider            VARCHAR(32)  NOT NULL COMMENT 'wechat/apple/google/phone/email',
  provider_user_id    VARCHAR(128) NOT NULL COMMENT '平台侧唯一用户标识',
  union_id            VARCHAR(128) DEFAULT NULL COMMENT '微信 unionid，可跨小程序/公众号统一',
  open_id             VARCHAR(128) DEFAULT NULL COMMENT '微信 openid',
  is_primary          TINYINT(1)   NOT NULL DEFAULT 0,
  created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_provider_user (provider, provider_user_id),
  UNIQUE KEY uk_platform_open_id (platform, open_id),
  KEY idx_binding_user_id (user_id),
  CONSTRAINT fk_binding_user_id FOREIGN KEY (user_id) REFERENCES app_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='三端账号与统一用户映射';

CREATE TABLE IF NOT EXISTS user_news_preference (
  user_id            BIGINT       NOT NULL,
  categories         JSON         NOT NULL,
  language           VARCHAR(16)  NOT NULL DEFAULT 'zh-CN',
  timezone           VARCHAR(64)  NOT NULL DEFAULT 'Asia/Shanghai',
  push_times         JSON         DEFAULT NULL COMMENT '多时间点配置，格式如 ["08:00","17:00"]',
  push_time          TIME         NOT NULL DEFAULT '08:00:00',
  push_interval_hours INT         NOT NULL DEFAULT 0 COMMENT '间隔推送小时数，0 表示关闭',
  last_pushed_at     DATETIME     DEFAULT NULL COMMENT '最近一次成功推送时间',
  enabled            TINYINT(1)   NOT NULL DEFAULT 1,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_preference_user_id FOREIGN KEY (user_id) REFERENCES app_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户新闻偏好';

CREATE TABLE IF NOT EXISTS news_item (
  id                 BIGINT       NOT NULL AUTO_INCREMENT,
  title              VARCHAR(300) NOT NULL,
  summary            TEXT         NOT NULL,
  source_name        VARCHAR(128) NOT NULL,
  source_url         VARCHAR(1024) NOT NULL,
  category           VARCHAR(64)  NOT NULL,
  region             VARCHAR(64)  DEFAULT NULL,
  language           VARCHAR(16)  NOT NULL DEFAULT 'zh-CN',
  published_at       DATETIME     NOT NULL,
  provider           VARCHAR(32)  NOT NULL COMMENT 'llm/openclaw',
  content_hash       CHAR(64)     NOT NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_news_item_hash (content_hash),
  KEY idx_news_item_published_at (published_at),
  KEY idx_news_item_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='标准化新闻内容';

CREATE TABLE IF NOT EXISTS daily_user_digest (
  id                 BIGINT       NOT NULL AUTO_INCREMENT,
  user_id            BIGINT       NOT NULL,
  digest_date        DATE         NOT NULL,
  items              JSON         NOT NULL COMMENT '当日新闻列表快照',
  source_strategy    VARCHAR(64)  NOT NULL DEFAULT 'hybrid',
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_user_digest_date (user_id, digest_date),
  KEY idx_digest_date (digest_date),
  CONSTRAINT fk_digest_user_id FOREIGN KEY (user_id) REFERENCES app_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户每日摘要';

CREATE TABLE IF NOT EXISTS push_device (
  id                 BIGINT       NOT NULL AUTO_INCREMENT,
  user_id            BIGINT       NOT NULL,
  platform           VARCHAR(16)  NOT NULL COMMENT 'miniapp/android/ios',
  device_token       VARCHAR(512) NOT NULL,
  token_hash         CHAR(64)     NOT NULL,
  status             VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE',
  app_version        VARCHAR(32)  DEFAULT NULL,
  os_version         VARCHAR(32)  DEFAULT NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_device_token_hash (platform, token_hash),
  KEY idx_push_device_user_id (user_id),
  KEY idx_push_device_status (status),
  CONSTRAINT fk_push_device_user_id FOREIGN KEY (user_id) REFERENCES app_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户推送设备';

CREATE TABLE IF NOT EXISTS push_task (
  id                 BIGINT       NOT NULL AUTO_INCREMENT,
  user_id            BIGINT       NOT NULL,
  digest_id          BIGINT       NOT NULL,
  platform           VARCHAR(16)  NOT NULL,
  status             VARCHAR(16)  NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING/PROCESSING/SUCCESS/FAILED/DEAD',
  retry_count        INT          NOT NULL DEFAULT 0,
  max_retry          INT          NOT NULL DEFAULT 3,
  next_retry_at      DATETIME     DEFAULT NULL,
  scheduled_at       DATETIME     NOT NULL,
  last_error_code    VARCHAR(64)  DEFAULT NULL,
  last_error_message VARCHAR(512) DEFAULT NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_push_task_status_next_retry (status, next_retry_at),
  KEY idx_push_task_user_id (user_id),
  KEY idx_push_task_digest_id (digest_id),
  CONSTRAINT fk_push_task_user_id FOREIGN KEY (user_id) REFERENCES app_user (user_id),
  CONSTRAINT fk_push_task_digest_id FOREIGN KEY (digest_id) REFERENCES daily_user_digest (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='推送任务';

CREATE TABLE IF NOT EXISTS push_log (
  id                 BIGINT       NOT NULL AUTO_INCREMENT,
  task_id            BIGINT       NOT NULL,
  user_id            BIGINT       NOT NULL,
  platform           VARCHAR(16)  NOT NULL,
  provider           VARCHAR(32)  NOT NULL COMMENT 'wechat/fcm/apns',
  request_payload    JSON         DEFAULT NULL,
  response_payload   JSON         DEFAULT NULL,
  response_code      VARCHAR(64)  DEFAULT NULL,
  success            TINYINT(1)   NOT NULL DEFAULT 0,
  error_message      VARCHAR(512) DEFAULT NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_push_log_task_id (task_id),
  KEY idx_push_log_user_id (user_id),
  KEY idx_push_log_created_at (created_at),
  CONSTRAINT fk_push_log_task_id FOREIGN KEY (task_id) REFERENCES push_task (id),
  CONSTRAINT fk_push_log_user_id FOREIGN KEY (user_id) REFERENCES app_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='推送发送日志';

SET FOREIGN_KEY_CHECKS = 1;
