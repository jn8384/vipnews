const { requestWithAuth } = require("../../utils/api");

Page({
  data: {
    loading: false,
    date: "",
    items: [],
    categories: [],
    activeCategory: "",
    filteredItems: [],
    generatedAt: "",
    error: "",
    statusText: "",
  },

  onShow() {
    this.loadPreferences();
    this.loadDigest(false);
  },

  onPullDownRefresh() {
    this.reloadDigest();
  },

  async reloadDigest() {
    this.setData({ items: [], filteredItems: [], error: "", statusText: "加载中。。。" });
    await this.loadDigest(true);
    wx.stopPullDownRefresh();
  },

  async onReloadTap() {
    await this.reloadDigest();
  },

  async loadPreferences() {
    try {
      const resp = await requestWithAuth({
        path: "/api/v1/news/preferences",
      });
      this.setData({
        categories: resp.data.categories || [],
      });
      const categories = resp.data.categories || [];
      const nextActive = categories.includes(this.data.activeCategory) ? this.data.activeCategory : (categories[0] || "");
      this.setData({
        categories,
        activeCategory: nextActive,
      });
      this.applyFilter();
    } catch (_err) {}
  },

  onSelectCategoryTap(e) {
    const category = e.currentTarget.dataset.category;
    if (!category || category === this.data.activeCategory) return;
    this.setData({ activeCategory: category });
    this.applyFilter();
  },

  async onMoreInfoTap() {
    const activeCategory = this.data.activeCategory;
    if (!activeCategory) {
      wx.showToast({ title: "请先选择分类", icon: "none" });
      return;
    }
    this.setData({ loading: true, error: "", statusText: "加载中。。。" });
    this.setData({ statusText: "加载中。。。" });
    try {
      const resp = await requestWithAuth({
        path: "/api/v1/news/more",
        method: "POST",
        data: { category: activeCategory, date: this.data.date },
      });
      const incoming = (resp.data.items || []).map((it) => ({ ...it, category: activeCategory }));
      const merged = [...this.data.items];
      for (const item of incoming) {
        const exists = merged.some((it) => it.title === item.title && it.sourceUrl === item.sourceUrl);
        if (!exists) merged.push(item);
      }
      this.setData({ items: merged });
      this.applyFilter();
      wx.showToast({ title: "已追加更多消息", icon: "success" });
      this.setData({ statusText: "" });
    } catch (err) {
      this.setData({ error: "加载失败，请重试。。。", statusText: "加载失败，请重试。。。" });
      wx.showToast({ title: "加载失败，请重试。。。", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  async loadDigest(force) {
    this.setData({ loading: true, error: "", statusText: "加载中。。。" });
    try {
      const date = new Date().toISOString().slice(0, 10);
      const resp = await requestWithAuth({
        path: `/api/v1/news/daily-digest?date=${date}${force ? "&force=1" : ""}`,
      });
      this.setData({
        date: resp.data.date,
        generatedAt: resp.data.generatedAt,
        items: resp.data.items || [],
        statusText: "",
      });
      this.applyFilter();
    } catch (err) {
      this.setData({ error: "加载失败，请重试。。。", statusText: "加载失败，请重试。。。" });
      wx.showToast({ title: "加载失败，请重试。。。", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  applyFilter() {
    const active = this.data.activeCategory;
    const items = this.data.items || [];
    const filteredItems = active ? items.filter((it) => it.category === active) : items;
    this.setData({ filteredItems });
  },
});
