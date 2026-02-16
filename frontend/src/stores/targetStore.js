import { create } from 'zustand';
import { 
  apiListTargets, 
  apiListPipelineTargets, 
  apiListTopTargets,
  apiCreateTarget, 
  apiUpdateTarget, 
  apiMoveTargetToPipeline,
  apiDeleteTarget,
  apiRescoreTargets,
} from '../lib/targets.js';

export const useTargetStore = create((set, get) => ({
  targets: [],
  pipelineTargets: [],
  topTargets: [],
  loading: false,
  error: null,

  async loadTargets() {
    set({ loading: true, error: null });
    try {
      const data = await apiListTargets();
      set({ targets: data, loading: false });
      return data;
    } catch (err) {
      const message = err.message || 'Failed to load targets';
      set({ loading: false, error: message });
      throw err;
    }
  },

  async loadPipelineTargets() {
    set({ loading: true, error: null });
    try {
      const data = await apiListPipelineTargets();
      // Convert to map format for DealTracker compatibility
      const targetsMap = {};
      for (const target of data) {
        const id = target._id || target.id;
        targetsMap[id] = {
          id,
          company: target.name,
          stage: target.stage,
          description: target.description || '',
          lastContacted: target.lastContacted || null,
          // Include other target fields for potential use
          industry: target.industry,
          location: target.location,
          headcount: target.headcount,
          score: target.score,
        };
      }
      set({ pipelineTargets: data, loading: false });
      return { targets: data, targetsMap };
    } catch (err) {
      const message = err.message || 'Failed to load pipeline targets';
      set({ loading: false, error: message });
      throw err;
    }
  },

  async loadTopTargets() {
    set({ loading: true, error: null });
    try {
      const data = await apiListTopTargets();
      set({ topTargets: data, loading: false });
      return data;
    } catch (err) {
      const message = err.message || 'Failed to load top targets';
      set({ loading: false, error: message });
      throw err;
    }
  },

  async createTarget(payload) {
    try {
      const created = await apiCreateTarget(payload);
      set((state) => ({
        targets: [created, ...state.targets],
        // If not in pipeline, add to topTargets
        topTargets: !created.stage ? [created, ...state.topTargets] : state.topTargets,
      }));
      return created;
    } catch (err) {
      const message = err.message || 'Failed to create target';
      set({ error: message });
      throw err;
    }
  },

  async updateTarget(id, updates) {
    try {
      const updated = await apiUpdateTarget(id, updates);
      set((state) => {
        const updatedTargets = state.targets.map(t => (t._id === id || t.id === id ? updated : t));
        const updatedPipeline = state.pipelineTargets.map(t => (t._id === id || t.id === id ? updated : t));
        const updatedTop = state.topTargets.map(t => (t._id === id || t.id === id ? updated : t));
        
        // If stage changed, move between lists
        const wasInPipeline = state.pipelineTargets.some(t => (t._id === id || t.id === id));
        const isInPipeline = updated.stage !== null && updated.stage !== undefined;
        
        let newPipeline = updatedPipeline;
        let newTop = updatedTop;
        
        if (!wasInPipeline && isInPipeline) {
          // Moved to pipeline
          newTop = newTop.filter(t => (t._id !== id && t.id !== id));
          newPipeline = [updated, ...newPipeline];
        } else if (wasInPipeline && !isInPipeline) {
          // Removed from pipeline
          newPipeline = newPipeline.filter(t => (t._id !== id && t.id !== id));
          newTop = [updated, ...newTop];
        }
        
        return {
          targets: updatedTargets,
          pipelineTargets: newPipeline,
          topTargets: newTop,
        };
      });
      return updated;
    } catch (err) {
      const message = err.message || 'Failed to update target';
      set({ error: message });
      throw err;
    }
  },

  async moveToPipeline(id) {
    try {
      const updated = await apiMoveTargetToPipeline(id);
      set((state) => {
        // Remove from topTargets, add to pipelineTargets
        const newTop = state.topTargets.filter(t => (t._id !== id && t.id !== id));
        const newPipeline = [updated, ...state.pipelineTargets];
        const updatedTargets = state.targets.map(t => (t._id === id || t.id === id ? updated : t));
        
        return {
          targets: updatedTargets,
          pipelineTargets: newPipeline,
          topTargets: newTop,
        };
      });
      return updated;
    } catch (err) {
      const message = err.message || 'Failed to move target to pipeline';
      set({ error: message });
      throw err;
    }
  },

  async rescoreTargets() {
    try {
      const result = await apiRescoreTargets();
      // 202: scoring runs in background; refetch after delay so new scores appear
      if (result?.accepted) {
        setTimeout(() => {
          get().loadTopTargets().catch(() => {});
        }, 10000);
      } else {
        await get().loadTopTargets();
      }
      return result;
    } catch (err) {
      const message = err.message || 'Re-score failed';
      set({ error: message });
      throw err;
    }
  },

  async deleteTarget(id) {
    try {
      await apiDeleteTarget(id);
      set((state) => ({
        targets: state.targets.filter(t => (t._id !== id && t.id !== id)),
        pipelineTargets: state.pipelineTargets.filter(t => (t._id !== id && t.id !== id)),
        topTargets: state.topTargets.filter(t => (t._id !== id && t.id !== id)),
      }));
    } catch (err) {
      const message = err.message || 'Failed to delete target';
      set({ error: message });
      throw err;
    }
  },
}));

