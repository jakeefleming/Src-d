import { create } from 'zustand';
import { apiListDeals, apiCreateDeal, apiUpdateDeal, apiDeleteDeal } from '../lib/deals.js';

export const useDealStore = create((set, get) => ({
  deals: {},
  loading: false,
  error: null,

  async loadDeals() {
    set({ loading: true, error: null });
    try {
      const data = await apiListDeals();
      // Convert array to map for easier access
      const dealsMap = {};
      for (const deal of data) {
        dealsMap[deal._id || deal.id] = {
          id: deal._id || deal.id,
          company: deal.company,
          stage: deal.stage,
          description: deal.description || '',
          lastContacted: deal.lastContacted || null,
        };
      }
      set({ deals: dealsMap, loading: false });
      return dealsMap;
    } catch (err) {
      const message = err.message || 'Failed to load deals';
      set({ loading: false, error: message });
      throw err;
    }
  },

  async addDeal(dealData) {
    const payload = {
      company: dealData.company || '',
      stage: dealData.stage || 'outreach',
      description: dealData.description || '',
      lastContacted: dealData.lastContacted || null,
    };
    try {
      const created = await apiCreateDeal(payload);
      const deal = {
        id: created._id || created.id,
        company: created.company,
        stage: created.stage,
        description: created.description || '',
        lastContacted: created.lastContacted || null,
      };
      set((state) => ({
        deals: { ...state.deals, [deal.id]: deal },
      }));
      return deal;
    } catch (err) {
      const message = err.message || 'Failed to create deal';
      set({ error: message });
      throw err;
    }
  },

  async updateDeal(id, updates) {
    try {
      const updated = await apiUpdateDeal(id, updates);
      const deal = {
        id: updated._id || updated.id,
        company: updated.company,
        stage: updated.stage,
        description: updated.description || '',
        lastContacted: updated.lastContacted || null,
      };
      set((state) => ({
        deals: { ...state.deals, [id]: deal },
      }));
      return deal;
    } catch (err) {
      const message = err.message || 'Failed to update deal';
      set({ error: message });
      throw err;
    }
  },

  async deleteDeal(id) {
    try {
      await apiDeleteDeal(id);
      set((state) => {
        const { [id]: removed, ...rest } = state.deals;
        return { deals: rest };
      });
    } catch (err) {
      const message = err.message || 'Failed to delete deal';
      set({ error: message });
      throw err;
    }
  },
}));

