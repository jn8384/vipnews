const { openrouter } = require("../config");

const SOURCE_QUALITY_BY_HOST = {
  "reuters.com": 0.95,
  "apnews.com": 0.92,
  "bbc.com": 0.9,
  "nytimes.com": 0.9,
  "wsj.com": 0.88,
  "bloomberg.com": 0.88,
};

function buildMockNewsByCategories(categories) {
  const nowTs = Date.now();
  return categories.slice(0, 5).map((cat, idx) => ({
    title: `最新${cat}全球要闻 ${idx + 1}`,
    summary: `${cat}主题实时摘要（mock），用于模型异常时兜底。`,
    sourceName: "mock-provider",
    sourceUrl: "https://example.com/news",
    category: cat,
    region: "global",
    publishedAt: new Date(nowTs - idx * 20 * 60 * 1000).toISOString(),
  }));
}

function buildPrompt(categories, limit) {
  return [
    "你是新闻编辑，请按用户偏好生成“最新全球新闻摘要”。",
    `用户关注分类：${categories.join(", ")}`,
    `当前时间：${new Date().toISOString()}`,
    "要求：",
    `1) 返回 JSON 数组，最多 ${limit} 条`,
    "2) 每条字段必须包含：title, summary, sourceName, sourceUrl, category, region, publishedAt",
    "3) summary 控制在 60 字以内",
    "4) sourceUrl 必须是可访问的 http/https 链接",
    "5) category 必须来自用户分类",
    "6) publishedAt 使用 ISO 时间字符串，优先返回最近 24 小时内新闻",
    "7) title 与 summary 必须和 category 主题强相关，不要泛化描述",
    "只返回 JSON，不要输出多余说明。",
  ].join("\n");
}

function parseNewsFromModel(content, limit) {
  const trimmed = content.trim();
  const start = trimmed.indexOf("[");
  const end = trimmed.lastIndexOf("]");
  if (start < 0 || end < 0 || end <= start) {
    throw new Error("LLM_OUTPUT_NOT_JSON_ARRAY");
  }
  const parsed = JSON.parse(trimmed.slice(start, end + 1));
  if (!Array.isArray(parsed)) {
    throw new Error("LLM_OUTPUT_INVALID_ARRAY");
  }
  return parsed
    .map((item) => ({
      title: String(item.title || "").slice(0, 120),
      summary: String(item.summary || "").slice(0, 200),
      sourceName: String(item.sourceName || "unknown").slice(0, 64),
      sourceUrl: String(item.sourceUrl || "https://example.com"),
      category: String(item.category || "world").trim(),
      region: String(item.region || "global"),
      publishedAt: item.publishedAt || new Date().toISOString(),
    }))
    .filter((item) => item.title && item.summary && /^https?:\/\//.test(item.sourceUrl))
    .slice(0, limit);
}

function getFreshnessScore(publishedAt) {
  const ts = new Date(publishedAt).getTime();
  if (Number.isNaN(ts)) return 0;
  const diffHours = (Date.now() - ts) / (60 * 60 * 1000);
  if (diffHours <= 0) return 1;
  if (diffHours >= 48) return 0;
  return Math.max(0, 1 - diffHours / 48);
}

function getTopicMatchScore(item, categories) {
  const normalizedCategories = (categories || []).map((it) => String(it || "").toLowerCase());
  const itemCategory = String(item.category || "").toLowerCase();
  if (normalizedCategories.includes(itemCategory)) return 1;

  const text = `${item.title || ""} ${item.summary || ""}`.toLowerCase();
  const matched = normalizedCategories.filter((cat) => cat && text.includes(cat));
  return Math.min(0.9, matched.length * 0.3);
}

function getSourceQualityScore(sourceUrl) {
  try {
    const host = new URL(sourceUrl).hostname.toLowerCase().replace(/^www\./, "");
    if (SOURCE_QUALITY_BY_HOST[host]) return SOURCE_QUALITY_BY_HOST[host];
    return 0.6;
  } catch (_err) {
    return 0.5;
  }
}

function rankNewsItems(items, categories, limit) {
  const ranked = (items || [])
    .filter((item) => getFreshnessScore(item.publishedAt) > 0)
    .map((item) => {
      const freshnessScore = getFreshnessScore(item.publishedAt);
      const topicMatchScore = getTopicMatchScore(item, categories);
      const sourceQualityScore = getSourceQualityScore(item.sourceUrl);
      const finalScore = 0.45 * freshnessScore + 0.4 * topicMatchScore + 0.15 * sourceQualityScore;
      return {
        ...item,
        _score: finalScore,
      };
    })
    .sort((a, b) => b._score - a._score)
    .slice(0, limit)
    .map(({ _score, ...item }) => item);

  if (ranked.length > 0) return ranked;
  return buildMockNewsByCategories(categories).slice(0, limit);
}

async function callOpenRouterModel(model, categories, limit) {
  if (!openrouter.apiKey) {
    throw new Error("OPENROUTER_NOT_CONFIGURED");
  }

  const url = `${openrouter.baseUrl}/chat/completions`;
  const headers = {
    Authorization: `Bearer ${openrouter.apiKey}`,
    "Content-Type": "application/json",
  };
  if (openrouter.siteUrl) headers["HTTP-Referer"] = openrouter.siteUrl;
  if (openrouter.appName) headers["X-Title"] = openrouter.appName;

  const payload = {
    model,
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: "You are a reliable global news assistant.",
      },
      {
        role: "user",
        content: `${buildPrompt(categories, limit)}\n\n请按格式返回：{"items":[...]}。`,
      },
    ],
  };

  const resp = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const data = await resp.json();
  if (!resp.ok || data.error) {
    throw new Error(data?.error?.message || "OPENROUTER_REQUEST_FAILED");
  }
  const content = data?.choices?.[0]?.message?.content || "";
  const parsedObj = JSON.parse(content);
  const items = parseNewsFromModel(JSON.stringify(parsedObj.items || []), limit);
  if (items.length === 0) {
    throw new Error("OPENROUTER_EMPTY_ITEMS");
  }
  return items;
}

async function buildNewsByOpenRouter(categories, limit) {
  const candidates = [openrouter.model, ...(openrouter.models || [])].filter(Boolean);
  let lastErr = null;
  for (const model of candidates) {
    try {
      return await callOpenRouterModel(model, categories, limit);
    } catch (err) {
      lastErr = err;
      console.warn(`[news] openrouter model failed: ${model} -> ${err.message}`);
    }
  }
  throw lastErr || new Error("OPENROUTER_ALL_MODELS_FAILED");
}

async function buildNewsByCategories(categories, limit = 10) {
  try {
    const items = await buildNewsByOpenRouter(categories, limit * 2);
    return rankNewsItems(items, categories, limit);
  } catch (err) {
    console.error("[news] openrouter failed", err.message);
    return rankNewsItems(buildMockNewsByCategories(categories), categories, limit);
  }
}

module.exports = {
  buildMockNewsByCategories,
  buildNewsByCategories,
};
