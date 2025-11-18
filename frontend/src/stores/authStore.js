import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { httpPost } from '../lib/http.js';

const TOKEN_KEY = 'authToken';

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      loading: false,
      error: null,

      async signup(userData) {
        set({ loading: true, error: null });
        try {
          const response = await httpPost('/api/auth/signup', userData);
          const { token, user } = response;
          localStorage.setItem(TOKEN_KEY, token);
          set({ user, token, loading: false });
          // Sync to user store
          const { useUserStore } = await import('./userStore.js');
          useUserStore.setState({ user });
          return { token, user };
        } catch (error) {
          const message = error.message || 'Failed to create account';
          set({ error: message, loading: false });
          throw error;
        }
      },

      async login(credentials) {
        set({ loading: true, error: null });
        try {
          const response = await httpPost('/api/auth/login', credentials);
          const { token, user } = response;
          localStorage.setItem(TOKEN_KEY, token);
          set({ user, token, loading: false });
          // Sync to user store
          const { useUserStore } = await import('./userStore.js');
          useUserStore.setState({ user });
          return { token, user };
        } catch (error) {
          const message = error.message || 'Invalid email or password';
          set({ error: message, loading: false });
          throw error;
        }
      },

      logout() {
        localStorage.removeItem(TOKEN_KEY);
        set({ user: null, token: null, error: null });
        // Clear user store
        import('./userStore.js').then(({ useUserStore }) => {
          useUserStore.setState({ user: null });
        });
      },

      setUser(user) {
        set({ user });
      },

      setError(error) {
        set({ error });
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ user: state.user, token: state.token }),
    }
  )
);

