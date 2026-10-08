import { create } from 'zustand';
import type { User, AuthResponse, ParentAuthResponse, LinkedStudentInfo } from '../types';

interface AuthState {
  user: User | null;
  token: string | null;
  linkedStudents: LinkedStudentInfo[];
  isAuthenticated: boolean;

  login: (authResponse: AuthResponse | ParentAuthResponse) => void;
  logout: () => void;
  initializeFromStorage: () => void;
  setUser: (user: User) => void;
  setLinkedStudents: (students: LinkedStudentInfo[]) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  linkedStudents: [],
  isAuthenticated: false,

  login: (authResponse: AuthResponse | ParentAuthResponse) => {
    const isParent = authResponse.role === 'PARENT';
    const parentResponse = isParent ? (authResponse as ParentAuthResponse) : null;
    const adminResponse = !isParent ? (authResponse as AuthResponse) : null;

    const user: User = {
      id: parentResponse?.parentId || 0,
      name: authResponse.name,
      phone: authResponse.phone,
      role: authResponse.role,
      schoolId: isParent ? null : (adminResponse?.schoolId === 0 ? null : (adminResponse?.schoolId ?? null)),
      parentId: parentResponse?.parentId,
    };

    localStorage.setItem('schoolpay_token', authResponse.token);
    localStorage.setItem('schoolpay_user', JSON.stringify(user));

    let students: LinkedStudentInfo[] = [];
    if (isParent && parentResponse?.students) {
      students = parentResponse.students;
      localStorage.setItem('schoolpay_students', JSON.stringify(students));
    } else {
      localStorage.removeItem('schoolpay_students');
    }

    set({ token: authResponse.token, user, linkedStudents: students, isAuthenticated: true });
  },

  logout: () => {
    localStorage.removeItem('schoolpay_token');
    localStorage.removeItem('schoolpay_user');
    localStorage.removeItem('schoolpay_students');
    set({ user: null, token: null, linkedStudents: [], isAuthenticated: false });
  },

  initializeFromStorage: () => {
    const token = localStorage.getItem('schoolpay_token');
    const userStr = localStorage.getItem('schoolpay_user');
    const studentsStr = localStorage.getItem('schoolpay_students');
    let linkedStudents: LinkedStudentInfo[] = [];
    if (studentsStr) {
      try {
        linkedStudents = JSON.parse(studentsStr);
      } catch (e) {
        localStorage.removeItem('schoolpay_students');
      }
    }

    if (token && userStr) {
      try {
        const user = JSON.parse(userStr) as User;
        set({ token, user, linkedStudents, isAuthenticated: true });
      } catch (error) {
        localStorage.removeItem('schoolpay_token');
        localStorage.removeItem('schoolpay_user');
        localStorage.removeItem('schoolpay_students');
        set({ user: null, token: null, linkedStudents: [], isAuthenticated: false });
      }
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
