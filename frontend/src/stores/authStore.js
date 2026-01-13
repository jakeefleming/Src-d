import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { httpPost } from '../lib/http.js';

const TOKEN_KEY = 'authToken';
const INACTIVITY_LIMIT_MS = 1000 * 60 * 60; // 1 hour of inactivity before logout

let logoutTimerId = null;
let inactivityTimerId = null;

function clearTimers() {
  if (logoutTimerId) {
    clearTimeout(logoutTimerId);
    logoutTimerId = null;
  }
  if (inactivityTimerId) {
    clearTimeout(inactivityTimerId);
    inactivityTimerId = null;
  }
}

function decodeToken(token) {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    return JSON.parse(atob(payload));
  } catch (err) {
    console.warn('Failed to decode token', err);
    return null;
  }
}

function scheduleLogout(exp, logoutFn) {
  if (!exp || !logoutFn) return;
  clearTimeout(logoutTimerId);
  const msUntilExpire = exp * 1000 - Date.now();
  if (msUntilExpire <= 0) {
    logoutFn();
    return;
  }
  logoutTimerId = setTimeout(() => {
    logoutFn();
  }, msUntilExpire);
}

function scheduleInactivity(logoutFn) {
  if (!logoutFn) return;
  const reset = () => {
    if (inactivityTimerId) clearTimeout(inactivityTimerId);
    inactivityTimerId = setTimeout(() => logoutFn(), INACTIVITY_LIMIT_MS);
  };

  ['click', 'mousemove', 'keydown', 'touchstart'].forEach(event => {
    window.addEventListener(event, reset);
  });

  // Start the timer initially
  reset();

  // Return cleanup to remove listeners (handled inside logout)
  return () => {
    ['click', 'mousemove', 'keydown', 'touchstart'].forEach(event => {
      window.removeEventListener(event, reset);
    });
  };
}

let removeInactivityListeners = null;

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      loading: false,
      error: null,
      expiresAt: null,

      async signup(userData) {
        set({ loading: true, error: null });
        try {
          const response = await httpPost('/api/auth/signup', userData);
          const { token, user } = response;
          localStorage.setItem(TOKEN_KEY, token);
          const payload = decodeToken(token);
          set({ user, token, loading: false, expiresAt: payload?.exp ? payload.exp * 1000 : null });
          if (payload?.exp) {
            scheduleLogout(payload.exp, get().logout);
          }
          if (removeInactivityListeners) removeInactivityListeners();
          removeInactivityListeners = scheduleInactivity(get().logout);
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
          const payload = decodeToken(token);
          set({ user, token, loading: false, expiresAt: payload?.exp ? payload.exp * 1000 : null });
          if (payload?.exp) {
            scheduleLogout(payload.exp, get().logout);
          }
          if (removeInactivityListeners) removeInactivityListeners();
          removeInactivityListeners = scheduleInactivity(get().logout);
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
        clearTimers();
        if (removeInactivityListeners) {
          removeInactivityListeners();
          removeInactivityListeners = null;
        }
        set({ user: null, token: null, error: null, expiresAt: null });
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

      setAuth(token, user) {
        localStorage.setItem(TOKEN_KEY, token);
        const payload = decodeToken(token);
        set({ user, token, expiresAt: payload?.exp ? payload.exp * 1000 : null });
        if (payload?.exp) {
          scheduleLogout(payload.exp, get().logout);
        }
        if (removeInactivityListeners) removeInactivityListeners();
        removeInactivityListeners = scheduleInactivity(get().logout);
        // Sync to user store
        import('./userStore.js').then(({ useUserStore }) => {
          useUserStore.setState({ user });
        });
      },

      initializeAuth() {
        const { token } = get();
        if (!token) return;
        const payload = decodeToken(token);
        const expMs = payload?.exp ? payload.exp * 1000 : null;
        if (!payload || (expMs && expMs <= Date.now())) {
          get().logout();
          return;
        }
        set({ expiresAt: expMs });
        scheduleLogout(payload.exp, get().logout);
        if (removeInactivityListeners) removeInactivityListeners();
        removeInactivityListeners = scheduleInactivity(get().logout);
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ user: state.user, token: state.token }),
    }
  )
);

