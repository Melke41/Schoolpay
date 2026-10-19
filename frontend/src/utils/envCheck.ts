/**
 * Validates that required environment variables
 * are set correctly at startup.
 * Logs warnings in development if misconfigured.
 */
export const checkEnvironment = () => {
  const apiUrl = import.meta.env.VITE_API_BASE_URL;
  const isDev = import.meta.env.DEV;

  if (!apiUrl) {
    console.warn(
      '[SchoolPay] VITE_API_BASE_URL is not set. ' +
      'Falling back to http://localhost:8080/api. ' +
      'This will fail in production.'
    );
  }

  if (!isDev && apiUrl?.includes('localhost')) {
    console.error(
      '[SchoolPay] CRITICAL: Production build is ' +
      'using localhost API URL. ' +
      'Set VITE_API_BASE_URL in your build config.'
    );
  }

  if (isDev) {
    console.info(
      `[SchoolPay] API URL: ${apiUrl || 'http://localhost:8080/api (default)'}`
    );
  }
};
