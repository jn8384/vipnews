const { requestWithAuth } = require("../../utils/api");

const RECOMMENDED_CATEGORIES = ["科技", "财经", "国际", "体育", "娱乐", "健康", "AI", "汽车", "能源", "教育"];

Page({
  data: {
    recommendedCategories: RECOMMENDED_CATEGORIES,
    selectedCategories: ["world", "tech"],
    categoryInput: "",
    pushTimes: ["08:00"],
    pushTimePickerValue: "08:00",
    intervalOptions: ["不使用间隔推送", "每4小时", "每6小时", "每8小时", "每12小时", "每24小时"],
    intervalHoursValues: [0, 4, 6, 8, 12, 24],
    pushIntervalHours: 0,
    intervalOptionIndex: 0,
    timezone: "Asia/Shanghai",
    language: "zh-CN",
    enabled: true,
    phoneNumber: "",
    subscribeTemplateId: "",
    subscribeConfigured: false,
    loading: false,
    dragging: false,
    draggingIndex: -1,
    dragOverIndex: -1,
    dragListTop: 0,
    dragItemHeight: 44,
  },

  onShow() {
    this.loadPreference();
    this.loadProfile();
    this.loadSubscribeConfig();
  },

  async loadPreference() {
    this.setData({ loading: true });
    try {
      const resp = await requestWithAuth({ path: "/api/v1/news/preferences" });
      this.setData({
        selectedCategories: resp.data.categories || [],
        pushTimes: resp.data.pushTimes && resp.data.pushTimes.length ? resp.data.pushTimes : [resp.data.pushTime || "08:00"],
        pushTimePickerValue: (resp.data.pushTimes && resp.data.pushTimes[0]) || resp.data.pushTime || "08:00",
        pushIntervalHours: Number(resp.data.pushIntervalHours || 0),
        intervalOptionIndex: this.getIntervalOptionIndex(Number(resp.data.pushIntervalHours || 0)),
        timezone: resp.data.timezone || "Asia/Shanghai",
        language: resp.data.language || "zh-CN",
        enabled: Boolean(resp.data.enabled),
      });
    } catch (err) {
      wx.showToast({ title: err.message, icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async loadProfile() {
    try {
      const resp = await requestWithAuth({ path: "/api/v1/user/profile" });
      this.setData({
        phoneNumber: resp.data.phoneNumber || "",
      });
    } catch (_err) {}
  },

  async loadSubscribeConfig() {
    try {
      const resp = await requestWithAuth({ path: "/api/v1/push/subscribe-config" });
      this.setData({
        subscribeTemplateId: resp.data.templateId || "",
        subscribeConfigured: Boolean(resp.data.configured),
      });
    } catch (_err) {
      this.setData({
        subscribeTemplateId: "",
        subscribeConfigured: false,
      });
    }
  },

  async ensurePushDeviceRegistered() {
    const localDeviceToken = wx.getStorageSync("vipnews_miniapp_device_token") || `miniapp_${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;
    wx.setStorageSync("vipnews_miniapp_device_token", localDeviceToken);
    await requestWithAuth({
      path: "/api/v1/push/register-device",
      method: "POST",
      data: {
        platform: "miniapp",
        deviceToken: localDeviceToken,
      },
    });
  },

  async onAuthorizeSubscribeTap() {
    if (!this.data.subscribeTemplateId) {
      wx.showToast({ title: "订阅模板未配置", icon: "none" });
      return;
    }
    this.setData({ loading: true });
    try {
      const subscribeResult = await new Promise((resolve, reject) => {
        wx.requestSubscribeMessage({
          tmplIds: [this.data.subscribeTemplateId],
          success: resolve,
          fail: reject,
        });
      });
      const status = subscribeResult[this.data.subscribeTemplateId];
      if (status !== "accept") {
        wx.showToast({ title: "你未同意订阅消息", icon: "none" });
        return;
      }

      await this.ensurePushDeviceRegistered();
      const sendResp = await requestWithAuth({
        path: "/api/v1/push/send-now",
        method: "POST",
      });

      if (sendResp?.data?.success) {
        wx.showToast({ title: "授权成功，已触发推送", icon: "success" });
      } else {
        wx.showToast({ title: `已授权，发送失败: ${sendResp?.data?.reason || "未知错误"}`, icon: "none" });
      }
    } catch (_err) {
      wx.showToast({ title: "订阅授权失败，请重试", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onCategoryInput(e) {
    this.setData({ categoryInput: e.detail.value });
  },

  addCategory(raw) {
    const value = String(raw || "").trim();
    if (!value) return;
    if (this.data.selectedCategories.includes(value)) {
      wx.showToast({ title: "该分类已存在", icon: "none" });
      return;
    }
    this.setData({
      selectedCategories: [...this.data.selectedCategories, value],
      categoryInput: "",
    });
  },

  onAddCategoryTap() {
    this.addCategory(this.data.categoryInput);
  },

  onTapRecommendedCategory(e) {
    const value = e.currentTarget.dataset.value;
    this.addCategory(value);
  },

  onRemoveCategory(e) {
    const value = e.currentTarget.dataset.value;
    this.setData({
      selectedCategories: this.data.selectedCategories.filter((it) => it !== value),
    });
  },

  onDragStart(e) {
    const index = Number(e.currentTarget.dataset.index);
    if (index < 0) return;
    this.setData({
      dragging: true,
      draggingIndex: index,
      dragOverIndex: index,
    });

    const query = wx.createSelectorQuery();
    query.select(".selected-list").boundingClientRect();
    query.select(".selected-item").boundingClientRect();
    query.exec((res) => {
      const listRect = res[0];
      const itemRect = res[1];
      if (!listRect || !itemRect) return;
      this.setData({
        dragListTop: listRect.top,
        dragItemHeight: itemRect.height || 44,
      });
    });
  },

  onDragMove(e) {
    if (!this.data.dragging) return;
    const touch = e.touches && e.touches[0];
    if (!touch) return;
    const relativeY = touch.clientY - this.data.dragListTop;
    const maxIndex = this.data.selectedCategories.length - 1;
    const targetIndex = Math.max(0, Math.min(maxIndex, Math.floor(relativeY / this.data.dragItemHeight)));
    if (targetIndex !== this.data.dragOverIndex) {
      this.setData({ dragOverIndex: targetIndex });
    }
  },

  onDragEnd() {
    if (!this.data.dragging) return;
    const from = this.data.draggingIndex;
    const to = this.data.dragOverIndex;
    if (from >= 0 && to >= 0 && from !== to) {
      const list = [...this.data.selectedCategories];
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved);
      this.setData({ selectedCategories: list });
    }
    this.setData({
      dragging: false,
      draggingIndex: -1,
      dragOverIndex: -1,
    });
  },

  onPushTimeChange(e) {
    this.setData({ pushTimePickerValue: e.detail.value });
  },

  onAddPushTime() {
    const value = this.data.pushTimePickerValue;
    if (!value) return;
    if (this.data.pushTimes.includes(value)) {
      wx.showToast({ title: "该推送时间已存在", icon: "none" });
      return;
    }
    if (this.data.pushTimes.length >= 8) {
      wx.showToast({ title: "最多设置8个时间点", icon: "none" });
      return;
    }
    this.setData({
      pushTimes: [...this.data.pushTimes, value].sort(),
    });
  },

  onRemovePushTime(e) {
    const value = e.currentTarget.dataset.value;
    const next = this.data.pushTimes.filter((it) => it !== value);
    if (!next.length) {
      wx.showToast({ title: "至少保留一个时间点", icon: "none" });
      return;
    }
    this.setData({ pushTimes: next });
  },

  getIntervalOptionIndex(hours) {
    const idx = this.data.intervalHoursValues.indexOf(hours);
    return idx >= 0 ? idx : 0;
  },

  onIntervalChange(e) {
    const index = Number(e.detail.value || 0);
    const hours = this.data.intervalHoursValues[index] || 0;
    this.setData({
      intervalOptionIndex: index,
      pushIntervalHours: hours,
    });
  },

  onEnabledChange(e) {
    this.setData({ enabled: e.detail.value });
  },

  async onGetPhoneNumber(e) {
    const code = e.detail?.code;
    if (!code || code === "getPhoneNumber:fail user deny") {
      wx.showToast({ title: "用户未授权手机号", icon: "none" });
      return;
    }
    this.setData({ loading: true });
    try {
      const resp = await requestWithAuth({
        path: "/api/v1/user/phone-number",
        method: "POST",
        data: { code },
      });
      this.setData({ phoneNumber: resp.data.phoneNumber || "" });
      wx.showToast({ title: "手机号授权成功", icon: "success" });
    } catch (err) {
      wx.showToast({ title: err.message, icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onSaveTap() {
    if (!this.data.selectedCategories.length) {
      wx.showToast({ title: "至少选择一个新闻类型", icon: "none" });
      return;
    }
    if (!this.data.pushTimes.length) {
      wx.showToast({ title: "至少设置一个推送时间", icon: "none" });
      return;
    }
    this.setData({ loading: true });
    try {
      await requestWithAuth({
        path: "/api/v1/news/preferences",
        method: "PUT",
        data: {
          categories: this.data.selectedCategories,
          language: this.data.language,
          timezone: this.data.timezone,
          pushTimes: this.data.pushTimes,
          pushIntervalHours: this.data.pushIntervalHours,
          enabled: this.data.enabled,
        },
      });
      await requestWithAuth({
        path: "/api/v1/user/profile",
        method: "PUT",
        data: {
          phoneNumber: this.data.phoneNumber || undefined,
        },
      });
      wx.showToast({ title: "保存成功", icon: "success" });
    } catch (err) {
      wx.showToast({ title: err.message, icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },
});
