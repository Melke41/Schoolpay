import axios, { type AxiosInstance } from 'axios';

// Use environment variable in production
// Falls back to localhost for development
export const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (
  error: unknown, 
  token: string | null = null
) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
};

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
    const token = localStorage.getItem('schoolpay_token');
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
    if (error.response?.status === 401 &&
        !originalRequest._retry &&
        !originalRequest.url?.includes('/auth/refresh') &&
        !originalRequest.url?.includes('/auth/login') &&
        !originalRequest.url?.includes('/auth/parent-login')) {
      
      if (isRefreshing) {
        // Queue this request until refresh completes
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(token => {
          originalRequest.headers.Authorization = 
            `Bearer ${token}`;
          return apiClient(originalRequest);
        }).catch(err => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // No refresh token in body needed — cookie is sent automatically by browser
        const response = await axios.post(
          `${BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true }
        );

        const { token: newAccessToken } = response.data.data;

        // Store ONLY the access token in localStorage
        localStorage.setItem('schoolpay_token', newAccessToken);

        // Update auth header
        apiClient.defaults.headers.common['Authorization'] = `Bearer ${newAccessToken}`;
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

        processQueue(null, newAccessToken);
        return apiClient(originalRequest);

      } catch (refreshError) {
        processQueue(refreshError, null);
        // Clear access token from storage
        localStorage.removeItem('schoolpay_token');
        localStorage.removeItem('schoolpay_user');
        localStorage.removeItem('schoolpay_students');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // Report only unexpected network / 5xx failures to Sentry, never 4xx business errors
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
