const express = require("express");
const { z } = require("zod");
const { getPreference, upsertPreference } = require("../services/preference-service");
const {
  generateDigestIfNeeded,
  getDigest,
  getDigestDateString,
  regenerateDigest,
  updateDigestItems,
} = require("../services/digest-service");
const { buildNewsByCategories } = require("../services/news-service");
const { saveNewsItems } = require("../services/news-storage-service");

const router = express.Router();

const categoryItemSchema = z.string().trim().min(1).max(32);
const pushTimeSchema = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);

const updatePreferenceSchema = z.object({
  categories: z.array(categoryItemSchema).min(1).max(20),
  language: z.enum(["zh-CN", "en-US"]).default("zh-CN"),
  timezone: z.string().min(1),
  pushTimes: z.array(pushTimeSchema).min(1).max(8),
  pushIntervalHours: z.number().int().min(0).max(24).default(0),
  enabled: z.boolean(),
});

router.get("/preferences", async (req, res) => {
  const data = await getPreference(req.user.userId);
  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data,
  });
});

router.put("/preferences", async (req, res) => {
  const parsed = updatePreferenceSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      code: 400,
      message: "参数错误",
      requestId: req.requestId,
      errors: parsed.error.issues,
    });
  }

  const dedupedCategories = [...new Set(parsed.data.categories.map((it) => it.trim()).filter(Boolean))];
  if (!dedupedCategories.length) {
    return res.status(400).json({
      code: 400,
      message: "参数错误",
      requestId: req.requestId,
      errors: [{ message: "至少需要一个有效分类" }],
    });
  }

  const dedupedPushTimes = [...new Set(parsed.data.pushTimes)];
  const data = await upsertPreference(req.user.userId, {
    ...parsed.data,
    categories: dedupedCategories,
    pushTimes: dedupedPushTimes,
    pushTime: dedupedPushTimes[0],
  });
  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data,
  });
});

router.get("/daily-digest", async (req, res) => {
  const date = req.query.date || getDigestDateString();
  const force = String(req.query.force || "") === "1";
  let digest;
  if (force) {
    digest = await regenerateDigest(req.user.userId, date);
  } else {
    digest = await getDigest(req.user.userId, date);
    if (!digest) {
      digest = await generateDigestIfNeeded(req.user.userId, date);
    }
  }

  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data: digest,
  });
});

router.post("/more", async (req, res) => {
  const category = String(req.body?.category || "").trim();
  if (!category) {
    return res.status(400).json({
      code: 400,
      message: "参数错误",
      requestId: req.requestId,
      errors: [{ message: "category 不能为空" }],
    });
  }
  const items = await buildNewsByCategories([category], 10);
  const normalized = (items || []).map((it) => ({ ...it, category }));
  await saveNewsItems(normalized);
  const date = req.body?.date || getDigestDateString();
  const digest = await getDigest(req.user.userId, date);
  if (digest) {
    const merged = [...(digest.items || [])];
    for (const item of normalized) {
      const exists = merged.some((it) => it.title === item.title && it.sourceUrl === item.sourceUrl);
      if (!exists) merged.push(item);
    }
    await updateDigestItems(req.user.userId, date, merged);
  }
  return res.json({
    code: 0,
    message: "success",
    requestId: req.requestId,
    data: {
      items: normalized,
    },
  });
});

module.exports = router;
