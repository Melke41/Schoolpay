import { create } from 'zustand';
import type { User, AuthResponse } from '../types';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;

  login: (authResponse: AuthResponse) => void;
  logout: () => void;
  initializeFromStorage: () => void;
  setUser: (user: User) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isAuthenticated: false,

  login: (authResponse: AuthResponse) => {
    const user: User = {
      id: 0, // Will be populated from backend later
      name: authResponse.name,
      phone: authResponse.phone,
      role: authResponse.role,
      schoolId: authResponse.schoolId === 0 ? null : authResponse.schoolId,
    };
    
    localStorage.setItem('schoolpay_token', authResponse.token);
    localStorage.setItem('schoolpay_user', JSON.stringify(user));
    set({ token: authResponse.token, user, isAuthenticated: true });
  },

  logout: () => {
    localStorage.removeItem('schoolpay_token');
    localStorage.removeItem('schoolpay_user');
    set({ user: null, token: null, isAuthenticated: false });
  },

  initializeFromStorage: () => {
    const token = localStorage.getItem('schoolpay_token');
    const userStr = localStorage.getItem('schoolpay_user');
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr) as User;
        set({ token, user, isAuthenticated: true });
      } catch (error) {
        localStorage.removeItem('schoolpay_token');
        localStorage.removeItem('schoolpay_user');
        set({ user: null, token: null, isAuthenticated: false });
      }
    }
  },

  setUser: (user: User) => {
    localStorage.setItem('schoolpay_user', JSON.stringify(user));
    set({ user });
  },
}));
