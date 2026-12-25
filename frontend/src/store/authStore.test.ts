import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from './authStore';
import axios from 'axios';
import {remember} from '../api/session';
import apiClient from '../api/client';

vi.mock('../api/client', () => ({
  default: {
    post: vi.fn(),
  },
}));

describe('useAuthStore', () => {
  beforeEach(() => {
    localStorage.clear();
    remember();
    document.documentElement.lang = 'en';
    useAuthStore.setState({
      user: null,
      token: null,
      linkedStudents: [],
      isAuthenticated: false,
      isInitialized: false,
    });
  });

  it('logs in a school admin and keeps the identity in memory', () => {
    useAuthStore.getState().login({
      token: 'admin-jwt-123',
      refreshToken: 'admin-refresh-123',
      role: 'SCHOOL_ADMIN',
      schoolId: 42,
      name: 'Selamawit Tadesse',
      phone: '0911223344',
    });

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.isInitialized).toBe(true);
    expect(state.token).toBe('admin-jwt-123');
    expect(state.user).toEqual({
      id: 42,
      name: 'Selamawit Tadesse',
      phone: '0911223344',
      role: 'SCHOOL_ADMIN',
      schoolId: 42,
      parentId: undefined,
    });
    expect(state.linkedStudents).toEqual([]);
    expect(localStorage.getItem('schoolpay_token')).toBeNull();
    expect(localStorage.getItem('schoolpay_students')).toBeNull();
  });

  it('maps SUPER_ADMIN schoolId=0 to null', () => {
    useAuthStore.getState().login({
      token: 'super-jwt',
      refreshToken: 'super-refresh',
      role: 'SUPER_ADMIN',
      schoolId: 0,
      name: 'Platform Admin',
      phone: '0911000000',
    });

    const state = useAuthStore.getState();
    expect(state.user?.schoolId).toBeNull();
    expect(state.user?.id).toBe(0);
  });

  it('logs in a parent with linkedStudents and preferredLanguage=am', () => {
    useAuthStore.getState().login({
      token: 'parent-jwt-456',
      refreshToken: 'parent-refresh-456',
      role: 'PARENT',
      parentId: 77,
      name: 'Abebe Kebede',
      phone: '0912345678',
      preferredLanguage: 'am',
      students: [
        {
          studentId: 1,
          studentName: 'Dawit Abebe',
          grade: 'Grade 5',
          schoolId: 10,
          schoolName: 'Abyssinia Academy',
          hasBus: false,
          isActive: true,
        },
      ],
    });

    const state = useAuthStore.getState();
    expect(state.user?.parentId).toBe(77);
    expect(state.user?.schoolId).toBeNull();
    expect(state.linkedStudents).toHaveLength(1);
    expect(state.linkedStudents[0].studentName).toBe('Dawit Abebe');
    expect(localStorage.getItem('schoolpay_language')).toBe('am');
    expect(document.documentElement.lang).toBe('am');
  });

  it('logs out, calls /auth/logout, and clears storage even if API call rejects', async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new Error('network error'));

    useAuthStore.getState().login({
      token: 'jwt-to-clear',
      refreshToken: 'refresh-to-clear',
      role: 'PARENT',
      parentId: 10,
      name: 'Abebe',
      phone: '0911111111',
      students: [
        {
          studentId: 1,
          studentName: 'Child',
          grade: 'Grade 1',
          schoolId: 1,
          schoolName: 'School',
          hasBus: false,
          isActive: true,
        },
      ],
    });

    await useAuthStore.getState().logout();

    expect(apiClient.post).toHaveBeenCalledWith('/auth/logout', {});
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.linkedStudents).toEqual([]);
    expect(localStorage.getItem('schoolpay_token')).toBeNull();
    expect(localStorage.getItem('schoolpay_user')).toBeNull();
    expect(localStorage.getItem('schoolpay_students')).toBeNull();
  });

  it('restores identity from a matching cookie session and ignores stored profile data', async () => {
    sessionStorage.setItem('schoolpay_session','tab-1');
    localStorage.setItem('schoolpay_user','{"role":"SUPER_ADMIN"}');
    const spy=vi.spyOn(axios,'post').mockResolvedValueOnce({data:{data:{
      sessionId:'tab-1',role:'SCHOOL_ADMIN',staffProfile:'CASHIER',schoolId:21,token:'new',phone:'09',name:'Staff'
    }}});
    await useAuthStore.getState().initializeFromStorage();
    expect(useAuthStore.getState().user?.staffProfile).toBe('CASHIER');
    expect(localStorage.getItem('schoolpay_user')).toBeNull();
    expect(localStorage.getItem('schoolpay_token')).toBeNull();
    spy.mockRestore();
  });

  it('clears only matching tab sessions without repeating server logout', () => {
    useAuthStore.getState().login({
      token:'secret', refreshToken:'', sessionId:'a', role:'SCHOOL_ADMIN', schoolId:1, name:'Staff', phone:'09',
    });
    const notify=(newValue:string)=>window.dispatchEvent(new StorageEvent('storage',{key:'schoolpay_logout',newValue}));
    notify('b');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    notify('a');
    expect(useAuthStore.getState().user).toBeNull();
    expect(sessionStorage.getItem('schoolpay_session')).toBeNull();
  });

  it('rejects legacy localStorage and recovers from corrupted JSON', () => {
    localStorage.setItem('schoolpay_token', 'stored-token');
    localStorage.setItem(
      'schoolpay_user',
      JSON.stringify({ id: 5, name: 'Admin', phone: '0911', role: 'SCHOOL_ADMIN', schoolId: 5 }),
    );
    localStorage.setItem('schoolpay_students', 'not-valid-json');

    useAuthStore.getState().initializeFromStorage();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().linkedStudents).toEqual([]);
    expect(localStorage.getItem('schoolpay_students')).toBeNull();

    // Corrupted user JSON clears session cleanly
    localStorage.setItem('schoolpay_user', '{bad-json');
    useAuthStore.getState().initializeFromStorage();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBeNull();
    expect(localStorage.getItem('schoolpay_token')).toBeNull();
  });
});
