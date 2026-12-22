import { create } from 'zustand';
import type { User, AuthResponse, ParentAuthResponse, LinkedStudentInfo } from '../types';
import { remember, purgeLegacy, renew } from '../api/session';
import apiClient from '../api/client';

interface AuthState {
  user: User | null;
  token: string | null;
  linkedStudents: LinkedStudentInfo[];
  isAuthenticated: boolean;
  isInitialized: boolean;

  login: (authResponse: AuthResponse | ParentAuthResponse) => void;
  logout: () => Promise<void>;
  initializeFromStorage: () => void;
  setUser: (user: User) => void;
  setLinkedStudents: (students: LinkedStudentInfo[]) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  linkedStudents: [],
  isAuthenticated: false,
  isInitialized: false,

  login: (authResponse: AuthResponse | ParentAuthResponse) => {
    const isParent = authResponse.role === 'PARENT';
    const parentResponse = isParent ? (authResponse as ParentAuthResponse) : null;
    const adminResponse = !isParent ? (authResponse as AuthResponse) : null;

    const user: User = {
      id: parentResponse?.parentId || (adminResponse?.schoolId === 0 ? 0 : (adminResponse?.schoolId ?? 0)),
      sessionId: authResponse.sessionId,
      staffProfile: authResponse.staffProfile,
      name: authResponse.name,
      phone: authResponse.phone,
      role: authResponse.role,
      schoolId: isParent ? null : (adminResponse?.schoolId === 0 ? null : (adminResponse?.schoolId ?? null)),
      parentId: parentResponse?.parentId,
    };

    remember(authResponse);
    if ('preferredLanguage' in authResponse && authResponse.preferredLanguage) {
      localStorage.setItem('schoolpay_language', authResponse.preferredLanguage);
      document.documentElement.lang = authResponse.preferredLanguage === 'am' ? 'am' : 'en';
    }

    const students = parentResponse?.students ?? [];
    set({
      user,
      token: authResponse.token,
      linkedStudents: students,
      isAuthenticated: true,
      isInitialized: true,
    });
  },

  logout: async () => {
    try {
      // Backend clears the HttpOnly cookie and revokes the server-side token
      await apiClient.post('/auth/logout', {});
    } catch {
      // Ignore errors — clear locally anyway
    }

    remember();
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      linkedStudents: [],
      isInitialized: true,
    });
  },

  initializeFromStorage: async () => {
    purgeLegacy();
    if (sessionStorage.getItem('schoolpay_session')) {
      try {
        const identity=await renew();
        useAuthStore.getState().login(identity);
        return;
      } catch {
        remember();
      }
    }
    set({isInitialized:true});
  },
  setUser: (user: User) => set({user}),
  setLinkedStudents: (linkedStudents: LinkedStudentInfo[]) => set({linkedStudents}),
}));
