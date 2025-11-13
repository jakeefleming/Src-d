import { create } from 'zustand';
import { apiGetCurrentUser, apiUpdateCurrentUser } from '../lib/users.js';
import { useAuthStore } from './authStore.js';

export const useUserStore = create((set, get) => ({
  user: null,
  loading: false,
  error: null,
  isEditing: false,

  setEditing(editing) {
    set({ isEditing: editing });
  },

  async loadUser() {
    const { token } = useAuthStore.getState();
    if (!token) {
      // Sync from auth store if available
      const { user } = useAuthStore.getState();
      if (user) {
        // Ensure arrays are initialized
        const initializedUser = {
          ...user,
          industries: Array.isArray(user.industries) ? user.industries : [],
          currentAssets: Array.isArray(user.currentAssets) ? user.currentAssets : [],
          recentExits: Array.isArray(user.recentExits) ? user.recentExits : [],
        };
        set({ user: initializedUser });
        return;
      }
      throw new Error('Not authenticated');
    }

    set({ loading: true, error: null });
    try {
      const data = await apiGetCurrentUser();
      // Ensure arrays are initialized
      const initializedUser = {
        ...data,
        industries: Array.isArray(data.industries) ? data.industries : [],
        currentAssets: Array.isArray(data.currentAssets) ? data.currentAssets : [],
        recentExits: Array.isArray(data.recentExits) ? data.recentExits : [],
      };
      set({ user: initializedUser });
      // Sync to auth store
      useAuthStore.getState().setUser(initializedUser);
    } catch (err) {
      set({ error: err.message || 'Failed to load user' });
      throw err;
    } finally {
      set({ loading: false });
    }
  },

  async ensureUser() {
    const current = get().user;
    if (current) {
      return current;
    }
    // Try to get from auth store first
    const { user: authUser } = useAuthStore.getState();
    if (authUser) {
      const initializedUser = {
        ...authUser,
        industries: Array.isArray(authUser.industries) ? authUser.industries : [],
        currentAssets: Array.isArray(authUser.currentAssets) ? authUser.currentAssets : [],
        recentExits: Array.isArray(authUser.recentExits) ? authUser.recentExits : [],
      };
      set({ user: initializedUser });
      return initializedUser;
    }
    // Load from API if not in either store
    await get().loadUser();
    return get().user;
  },

  updateLocal(field, value) {
    const curr = get().user || {};
    set({ user: { ...curr, [field]: value } });
  },

  addToArray(field, value) {
    const curr = get().user;
    if (!curr) {
      console.warn('Cannot add to array: user not loaded');
      return;
    }
    const arr = Array.isArray(curr[field]) ? curr[field] : [];
    if (!value || arr.includes(value)) return;
    set({ user: { ...curr, [field]: [...arr, value] } });
  },

  removeFromArray(field, value) {
    const curr = get().user || {};
    const arr = Array.isArray(curr[field]) ? curr[field] : [];
    set({ user: { ...curr, [field]: arr.filter(v => v !== value) } });
  },

  async saveUser() {
    const curr = get().user;
    if (!curr) throw new Error('No user to save');
    set({ loading: true, error: null });
    try {
      const updated = await apiUpdateCurrentUser(curr);
      set({ user: updated, isEditing: false });
      // Sync to auth store
      useAuthStore.getState().setUser(updated);
      return updated;
    } catch (err) {
      set({ error: err.message || 'Failed to save user' });
      throw err;
    } finally {
      set({ loading: false });
    }
  },
}));


