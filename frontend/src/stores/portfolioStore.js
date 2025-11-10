import { create } from 'zustand';
import { apiCreateAsset, apiListAssets, apiUpdateAsset, apiDeleteAsset } from '../lib/portfolio.js';

export const usePortfolioStore = create((set, get) => ({
  assets: [],
  loading: false,
  error: null,

  async loadAssets() {
    set({ loading: true, error: null });
    try {
      const data = await apiListAssets();
      set({ assets: data });
    } catch (err) {
      set({ error: err.message || 'Failed to load assets' });
      throw err;
    } finally {
      set({ loading: false });
    }
  },

  async addAsset(partial) {
    const payload = {
      name: '',
      industry: 'Uncategorized',
      entryDate: new Date().toISOString().slice(0, 10),
      value: 0,
      stage: 'New',
      ...(partial || {}),
    };
    const created = await apiCreateAsset(payload);
    set({ assets: [created, ...get().assets] });
    return created;
  },

  async updateAsset(id, updates) {
    const updated = await apiUpdateAsset(id, updates);
    set({ assets: get().assets.map(a => (a._id === id || a.id === id ? updated : a)) });
    return updated;
  },

  async deleteAsset(id) {
    await apiDeleteAsset(id);
    set({ assets: get().assets.filter(a => (a._id || a.id) !== id) });
  },
}));


