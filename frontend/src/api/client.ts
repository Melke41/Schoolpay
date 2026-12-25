import axios, { type AxiosInstance } from 'axios';

// Use environment variable in production
// Falls back to localhost for development
import { access, base, currentSession, interactive, endSession, renew, transientRefreshFailure } from './session';
export const BASE_URL = base;

const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  },
  timeout: 15000, // 15 seconds for production
  withCredentials: true,
});

// Request interceptor — attach access token
apiClient.interceptors.request.use(
  (config) => {
    const token = access();
    const request = config as typeof config & { _session?: string };
    if (request._session && request._session !== currentSession()) throw new Error('Session changed');
    request._session = currentSession();
    if (token && interactive()) config.headers['X-Requested-With']='SchoolPay-Active';
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle 401 with refresh
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Handle 429 Rate Limit
    if (error.response?.status === 429) {
      return Promise.reject({
        ...error,
        isRateLimited: true,
        message:
          error.response.data?.message ||
          'Too many requests. Please wait before trying again.',
      });
    }

    // Logout also needs a valid bearer to revoke the server session.
    if (error.response?.status === 401 && currentSession() && originalRequest &&
        !originalRequest._retry && (originalRequest.url === '/auth/logout' || !originalRequest.url?.includes('/auth/'))) {
      if (originalRequest._session && originalRequest._session !== currentSession()) throw error;
      originalRequest._retry = true;
      const previous = currentSession();
      try {
        // A late 401 may already have been handled by a concurrent refresh.
        const sent = originalRequest.headers?.Authorization;
        if (!sent || sent === 'Bearer ' + access()) await renew();
        if (previous!==currentSession()) throw new Error('Session changed');
        return apiClient(originalRequest);
      } catch (failure) {
        if (previous===currentSession() && !transientRefreshFailure(failure)) {
          endSession();
          window.location.href = '/login';
        }
        return Promise.reject(failure);
      }
    }
    const status = error.response?.status;
    const isNetworkError = !error.response;
    const isServerError = status && status >= 500 && status <= 599;

    if ((isNetworkError || isServerError) && import.meta.env.VITE_SENTRY_DSN) {
      import('@sentry/react').then((Sentry) => {
        // Axios errors include the original request body and headers.
        Sentry.captureException(new Error(isNetworkError ? 'API network error' : 'API HTTP ' + status));
      }).catch(() => {});
    }

    return Promise.reject(error);
  }
);

export default apiClient;
