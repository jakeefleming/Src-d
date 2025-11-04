import { create } from 'zustand';
import { apiCreateAsset, apiListAssets } from '../lib/portfolio.js';
import { useUserStore } from './userStore.js';

export const usePortfolioStore = create((set, get) => ({
  assets: [],
  loading: false,
  error: null,

  async loadAssets() {
    set({ loading: true, error: null });
    try {
      const ensured = await useUserStore.getState().ensureUser();
      const data = await apiListAssets(ensured._id);
      set({ assets: data });
    } catch (err) {
      set({ error: err.message || 'Failed to load assets' });
      throw err;
    } finally {
      set({ loading: false });
    }
  },

  async addAsset(partial) {
    const ensured = await useUserStore.getState().ensureUser();
    const payload = {
      name: '',
      industry: 'Uncategorized',
      entryDate: new Date().toISOString().slice(0, 10),
      value: 0,
      stage: 'New',
      ...(partial || {}),
    };
    const created = await apiCreateAsset(ensured._id, payload);
    set({ assets: [created, ...get().assets] });
    return created;
  },
}));


