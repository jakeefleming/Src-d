import { create } from 'zustand';
import {
  apiGetDashboard,
  apiSaveDashboard,
  apiSyncDashboard,
  apiGetDashboardSnapshot,
} from '../lib/dashboard.js';

function fromResponse(data = {}) {
  return {
    dashboardId: data.id ?? null,
    name: data.name ?? 'default',
    thesis: data.thesis ?? '',
    thesisDraft: data.thesis ?? '',
    activeDeals: data.activeDeals ?? 0,
    companiesReviewed: data.companiesReviewed ?? 0,
    matchesFound: data.matchesFound ?? 0,
    pipelineStages: Array.isArray(data.pipelineStages) ? data.pipelineStages : [],
    aiSuggestions: Array.isArray(data.aiSuggestions) ? data.aiSuggestions : [],
    metadata: data.metadata ?? null,
    updatedAt: data.updatedAt ?? null,
    createdAt: data.createdAt ?? null,
  };
}

export const useDashboardStore = create((set, get) => ({
  loading: false,
  saving: false,
  syncing: false,
  error: null,
  dashboardId: null,
  name: 'default',
  thesis: '',
  thesisDraft: '',
  activeDeals: 0,
  companiesReviewed: 0,
  matchesFound: 0,
  pipelineStages: [],
  aiSuggestions: [],
  metadata: null,
  updatedAt: null,
  createdAt: null,
  snapshot: null,

  async fetchDashboard({ name } = {}) {
    const targetName = name || get().name || 'default';
    set({ loading: true, error: null });
    try {
      const data = await apiGetDashboard(targetName);
      const mapped = fromResponse({ ...data, name: targetName });
      set({ ...mapped, loading: false, error: null, snapshot: null });
      return mapped;
    } catch (err) {
      const message = err.message || 'Failed to load dashboard';
      set({ loading: false, error: message });
      throw err;
    }
  },

  setThesisDraft(thesis) {
    set({ thesisDraft: thesis });
  },

  async saveDashboard(overrides = {}) {
    const state = get();
    const payload = {
      name: overrides.name || state.name || 'default',
      thesis: overrides.thesis ?? state.thesisDraft,
      activeDeals: overrides.activeDeals ?? state.activeDeals,
      companiesReviewed: overrides.companiesReviewed ?? state.companiesReviewed,
      matchesFound: overrides.matchesFound ?? state.matchesFound,
      pipelineStages: overrides.pipelineStages ?? state.pipelineStages,
      aiSuggestions: overrides.aiSuggestions ?? state.aiSuggestions,
      metadata: overrides.metadata ?? state.metadata,
    };

    set({ saving: true, error: null });
    try {
      const data = await apiSaveDashboard(payload);
      const mapped = fromResponse({ ...data, name: payload.name });
      set({ ...mapped, saving: false, error: null });
      return mapped;
    } catch (err) {
      const message = err.message || 'Failed to save dashboard';
      set({ saving: false, error: message });
      throw err;
    }
  },

  async syncFromTargets({ targets = [], metadata = {}, name } = {}) {
    const state = get();
    set({ syncing: true, error: null });
    try {
      const data = await apiSyncDashboard({
        name: name || state.name || 'default',
        targets,
        thesis: state.thesisDraft,
        metadata,
      });
      const mapped = fromResponse(data);
      set({ ...mapped, syncing: false, error: null });
      return mapped;
    } catch (err) {
      const message = err.message || 'Failed to sync dashboard';
      set({ syncing: false, error: message });
      throw err;
    }
  },

  async refreshSnapshot({ name } = {}) {
    const state = get();
    set({ loading: true, error: null });
    try {
      const data = await apiGetDashboardSnapshot(name || state.name || 'default');
      // Always use the values from the API response, even if they're 0
      set({
        snapshot: data,
        loading: false,
        error: null,
        activeDeals: typeof data.activeDeals === 'number' ? data.activeDeals : 0,
        companiesReviewed: typeof data.companiesReviewed === 'number' ? data.companiesReviewed : 0,
        matchesFound: typeof data.matchesFound === 'number' ? data.matchesFound : 0,
        pipelineStages: Array.isArray(data.pipelineStages) ? data.pipelineStages : [],
        metadata: data.metadata ?? state.metadata,
      });
      return data;
    } catch (err) {
      const message = err.message || 'Failed to refresh snapshot';
      set({ loading: false, error: message });
      throw err;
    }
  },
}));

