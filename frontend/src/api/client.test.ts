import {access,remember} from "./session";
import { beforeEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';
import apiClient, { BASE_URL } from './client';

describe('apiClient interceptors & token refresh', () => {
  beforeEach(() => {
    localStorage.clear();
    remember();
    delete apiClient.defaults.headers.common['Authorization'];
    vi.restoreAllMocks();
  });

  it('attaches Bearer token from memory on outgoing requests', async () => {
    remember({token:"my-access-token",sessionId:"device"});

    const adapter = vi.fn().mockResolvedValue({
      data: { success: true },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    });
    apiClient.defaults.adapter = adapter;

    await apiClient.get('/parent/dashboard');

    expect(adapter).toHaveBeenCalledTimes(1);
    const sentConfig = adapter.mock.calls[0][0];
    expect(sentConfig.headers.Authorization).toBe('Bearer my-access-token');
  });

  it('tags 429 rate-limit errors with isRateLimited=true', async () => {
    apiClient.defaults.adapter = vi.fn().mockRejectedValue({
      response: { status: 429, data: { message: 'Slow down' } },
      config: { url: '/auth/login', headers: {} },
    });

    await expect(apiClient.post('/auth/login', {})).rejects.toMatchObject({
      isRateLimited: true,
      message: 'Slow down',
    });
  });

  it('refreshes token once on 401 and queues concurrent failing requests', async () => {
    remember({token:"expired-token",sessionId:"device"});

    let callCount = 0;
    apiClient.defaults.adapter = vi.fn().mockImplementation((config) => {
      callCount += 1;
      if (config.headers.Authorization === 'Bearer expired-token') {
        return Promise.reject({
          response: { status: 401 },
          config,
        });
      }
      return Promise.resolve({
        data: { ok: true, url: config.url, callCount },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      });
    });

    const axiosPostSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { data: { token: "fresh-access-token",sessionId:"device" } },
    });

    const [res1, res2] = await Promise.all([
      apiClient.get('/parent/dashboard'),
      apiClient.get('/parent/payments'),
    ]);

    expect(axiosPostSpy).toHaveBeenCalledTimes(1);
    expect(axiosPostSpy).toHaveBeenCalledWith(
      `${BASE_URL}/auth/refresh`,
      {sessionId:"device"},
      { withCredentials: true,timeout:15000 },
    );
    expect(access()).toBe("fresh-access-token");
    expect(localStorage.getItem("schoolpay_token")).toBeNull();
    expect(res1.data.ok).toBe(true);
    expect(res2.data.ok).toBe(true);
  });

  it('clears storage and redirects to /login when refresh fails', async () => {
    remember({token:"expired-token",sessionId:"device"});
    localStorage.setItem('schoolpay_user', '{"id":1}');
    localStorage.setItem('schoolpay_students', '[]');

    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: '/parent/home' },
    });

    apiClient.defaults.adapter = vi.fn().mockRejectedValue({
      response: { status: 401 },
      config: { url: '/parent/dashboard', headers: {} },
    });

    vi.spyOn(axios, 'post').mockRejectedValueOnce(new Error('Refresh expired'));

    await expect(apiClient.get('/parent/dashboard')).rejects.toThrow('Refresh expired');

    expect(localStorage.getItem('schoolpay_token')).toBeNull();
    expect(localStorage.getItem('schoolpay_user')).toBeNull();
    expect(localStorage.getItem('schoolpay_students')).toBeNull();
    expect(window.location.href).toBe('/login');

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('allows refresh to retry after a temporary network failure', async () => {
    remember({token:'old',sessionId:'device'});
    apiClient.defaults.adapter = vi.fn().mockRejectedValue({
      response:{status:401}, config:{url:'/parent/dashboard', headers:{}},
    });
    vi.spyOn(axios,'post').mockRejectedValueOnce(new axios.AxiosError('timeout'));
    await expect(apiClient.get('/parent/dashboard')).rejects.toThrow('timeout');
    expect(access()).toBe('old');
    expect(sessionStorage.getItem('schoolpay_session')).toBe('device');
  });

  it('renews an expired bearer for server logout', async () => {
    remember({token:'old',sessionId:'device'});
    apiClient.defaults.adapter = vi.fn().mockImplementation(config =>
      config.headers.Authorization==='Bearer old'
        ? Promise.reject({response:{status:401},config})
        : Promise.resolve({status:200,config}));
    vi.spyOn(axios,'post').mockResolvedValueOnce({data:{data:{token:'fresh',sessionId:'device'}}});
    const result=await apiClient.post('/auth/logout',{});
    expect(result.config.headers.Authorization).toBe('Bearer fresh');
  });

  it('does not attempt refresh on 401 from /auth/login or /auth/refresh', async () => {
    const axiosPostSpy = vi.spyOn(axios, 'post');

    apiClient.defaults.adapter = vi.fn().mockRejectedValue({
      response: { status: 401 },
      config: { url: '/auth/login', headers: {} },
    });

    await expect(apiClient.post('/auth/login', {})).rejects.toMatchObject({
      response: { status: 401 },
    });
    expect(axiosPostSpy).not.toHaveBeenCalled();
  });
});
