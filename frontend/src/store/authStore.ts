import { create } from 'zustand';
import type { User, AuthResponse, ParentAuthResponse, LinkedStudentInfo } from '../types';
import { remember, purgeLegacy, renew, currentSession, endSession, logoutKey, transientRefreshFailure } from '../api/session';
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
    const previous = currentSession();
    try {
      // Backend clears the HttpOnly cookie and revokes the server-side token
      await apiClient.post('/auth/logout', {});
    } catch {
      // Ignore errors — clear locally anyway
    }

    if (previous !== currentSession()) return;
    endSession();
    set(signedOut);
  },

  initializeFromStorage: async () => {
    purgeLegacy();
    const expected = sessionStorage.getItem('schoolpay_session');
    if (expected) {
      try {
        const identity=await renew();
        if (currentSession()===expected) useAuthStore.getState().login(identity);
        return;
      } catch (error) {
        if (expected===sessionStorage.getItem('schoolpay_session') && !transientRefreshFailure(error)) remember();
      }
    }
    set({isInitialized:true});
  },
  setUser: (user: User) => set({user}),
  setLinkedStudents: (linkedStudents: LinkedStudentInfo[]) => set({linkedStudents}),
}));

const signedOut = {
  user: null, token: null, linkedStudents: [], isAuthenticated: false, isInitialized: true,
};

window.addEventListener('storage', event => {
  if (event.key !== logoutKey || !event.newValue ||
      event.newValue !== sessionStorage.getItem('schoolpay_session')) return;
  remember();
  useAuthStore.setState(signedOut);
});
