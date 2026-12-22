import axios, { type AxiosInstance } from 'axios';

// Use environment variable in production
// Falls back to localhost for development
import { access, base, currentSession, interactive, remember, renew } from './session';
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

    // If 401 and not already retrying and not 
    // the refresh/login endpoint itself
    if (error.response?.status === 401 && currentSession() && originalRequest &&
        !originalRequest._retry && !originalRequest.url?.includes('/auth/')) {
      originalRequest._retry = true;
      const previous = currentSession();
      try {
        await renew();
        if (previous!==currentSession()) throw new Error('Session changed');
        return apiClient(originalRequest);
      } catch (failure) {
        if (previous===currentSession()) {
          remember();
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
