import { create } from 'zustand';
import { apiCreateUser, apiGetUser, apiUpdateUser } from '../lib/users.js';

const CURRENT_USER_ID_KEY = 'currentUserId';

export const useUserStore = create((set, get) => ({
  user: null,
  loading: false,
  error: null,
  isEditing: false,

  setEditing(editing) {
    set({ isEditing: editing });
  },

  async ensureUser() {
    let id = localStorage.getItem(CURRENT_USER_ID_KEY);
    if (!id) {
      const created = await apiCreateUser({});
      id = created._id;
      localStorage.setItem(CURRENT_USER_ID_KEY, id);
      set({ user: created });
      return created;
    }
    return { _id: id };
  },

  async loadUser() {
    set({ loading: true, error: null });
    try {
      const ensured = await get().ensureUser();
      const data = await apiGetUser(ensured._id);
      set({ user: data });
    } catch (err) {
      set({ error: err.message || 'Failed to load user' });
    } finally {
      set({ loading: false });
    }
  },

  updateLocal(field, value) {
    const curr = get().user || {};
    set({ user: { ...curr, [field]: value } });
  },

  addToArray(field, value) {
    const curr = get().user || {};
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
    if (!curr?._id) throw new Error('No user to save');
    set({ loading: true, error: null });
    try {
      const updated = await apiUpdateUser(curr._id, curr);
      set({ user: updated, isEditing: false });
      return updated;
    } catch (err) {
      set({ error: err.message || 'Failed to save user' });
      throw err;
    } finally {
      set({ loading: false });
    }
  },
}));


