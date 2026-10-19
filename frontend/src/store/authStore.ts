import { create } from 'zustand';
import type { User, AuthResponse, ParentAuthResponse, LinkedStudentInfo } from '../types';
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
      name: authResponse.name,
      phone: authResponse.phone,
      role: authResponse.role,
      schoolId: isParent ? null : (adminResponse?.schoolId === 0 ? null : (adminResponse?.schoolId ?? null)),
      parentId: parentResponse?.parentId,
    };

    localStorage.setItem('schoolpay_token', authResponse.token);
    if (authResponse.refreshToken) {
      localStorage.setItem('schoolpay_refresh_token', authResponse.refreshToken);
    }
    localStorage.setItem('schoolpay_user', JSON.stringify(user));

    if ('preferredLanguage' in authResponse && authResponse.preferredLanguage) {
      localStorage.setItem('schoolpay_language', authResponse.preferredLanguage);
      document.documentElement.lang = authResponse.preferredLanguage === 'am' ? 'am' : 'en';
    }

    let students: LinkedStudentInfo[] = [];
    if (isParent && parentResponse?.students) {
      students = parentResponse.students;
      localStorage.setItem('schoolpay_students', JSON.stringify(students));
    } else {
      localStorage.removeItem('schoolpay_students');
    }

    set({
      user,
      token: authResponse.token,
      linkedStudents: students,
      isAuthenticated: true,
      isInitialized: true,
    });
  },

  logout: async () => {
    const refreshToken = localStorage.getItem('schoolpay_refresh_token');

    if (refreshToken) {
      try {
        await apiClient.post('/auth/logout', { refreshToken });
      } catch {
        // Ignore errors — clear locally anyway
      }
    }

    localStorage.removeItem('schoolpay_token');
    localStorage.removeItem('schoolpay_refresh_token');
    localStorage.removeItem('schoolpay_user');
    localStorage.removeItem('schoolpay_students');

    set({
      user: null,
      token: null,
      isAuthenticated: false,
      linkedStudents: [],
      isInitialized: true,
    });
  },

  initializeFromStorage: () => {
    const token = localStorage.getItem('schoolpay_token');
    const userStr = localStorage.getItem('schoolpay_user');
    const studentsStr = localStorage.getItem('schoolpay_students');

    let linkedStudents: LinkedStudentInfo[] = [];
    if (studentsStr) {
      try {
        linkedStudents = JSON.parse(studentsStr);
      } catch {
        localStorage.removeItem('schoolpay_students');
      }
    }

    if (token && userStr) {
      try {
        const user = JSON.parse(userStr) as User;
        set({
          token,
          user,
          linkedStudents,
          isAuthenticated: true,
          isInitialized: true,
        });
      } catch {
        localStorage.removeItem('schoolpay_token');
        localStorage.removeItem('schoolpay_refresh_token');
        localStorage.removeItem('schoolpay_user');
        localStorage.removeItem('schoolpay_students');
        set({
          user: null,
          token: null,
          linkedStudents: [],
          isAuthenticated: false,
          isInitialized: true,
        });
      }
    } else {
      set({ isInitialized: true });
    }
  },

  setUser: (user: User) => {
    localStorage.setItem('schoolpay_user', JSON.stringify(user));
    set({ user });
  },

  setLinkedStudents: (students: LinkedStudentInfo[]) => {
    localStorage.setItem('schoolpay_students', JSON.stringify(students));
    set({ linkedStudents: students });
  },
}));
