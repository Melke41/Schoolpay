import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Sentry from '@sentry/react';
import './index.css';
import { useAuthStore } from './store/authStore';
import App from './App.tsx';
import { DevAgentationToolbar } from './components/common/DevAgentationToolbar';
import { checkEnvironment } from './utils/envCheck';
import { showError, getErrorMessage } from './utils/toast';

// Validate environment on startup
checkEnvironment();

// Retire the parent API cache created by earlier service workers.
if ('caches' in window) {
  void caches.delete('parent-api-cache').catch(() => {
    console.warn('Offline cache cleanup unavailable');
  });
}

// Initialize Sentry ONLY when VITE_SENTRY_DSN is explicitly configured
const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.MODE || 'production',
    release: import.meta.env.VITE_APP_VERSION || '1.0.0',
    // Disable session replay completely to protect student/parent privacy
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    beforeSend(event) {
      // Scrub sensitive query parameters from URLs
      if (event.request?.url) {
        event.request.url = event.request.url.replace(
          /([?&])(token|refresh_token|pin|password|secret|key|txRef|trx_ref|contact|studentName|feeTypeName)=[^&#]*/gi,
          '$1$2=[REDACTED]'
        );
      }

      // Drop form input breadcrumbs
      if (event.breadcrumbs) {
        event.breadcrumbs = event.breadcrumbs.filter(
          (b) => b.category !== 'ui.input' && !b.message?.toLowerCase().includes('password')
        );
      }

      // Tag ONLY user role, never personal details
      try {
        const storedUser = localStorage.getItem('schoolpay_user');
        if (storedUser) {
          const user = JSON.parse(storedUser);
          if (user?.role) {
            event.tags = { ...event.tags, role: user.role };
          }
        }
      } catch {
        // Ignore parsing errors
      }

      return event;
    },
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30 * 1000,
    },
    mutations: {
      onError: (error: unknown) => {
        showError(getErrorMessage(error));
      },
    },
  },
});

// A shared device can change hands without a full page reload.
useAuthStore.subscribe((current, previous) => {
  if (current.user?.id !== previous.user?.id || current.user?.role !== previous.user?.role ||
      current.isAuthenticated !== previous.isAuthenticated) queryClient.clear();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
    <DevAgentationToolbar />
  </StrictMode>,
);
