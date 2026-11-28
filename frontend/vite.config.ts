import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'SchoolPay',
        short_name: 'SchoolPay',
        description: 'Pay school fees digitally in Ethiopia',
        theme_color: '#1A56DB',
        background_color: '#F8FAFC',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        lang: 'en',
        categories: ['finance', 'education'],
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Pay Fees',
            short_name: 'Pay',
            description: 'Pay school fees',
            url: '/parent/pay',
            icons: [{ src: '/icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Payment History',
            short_name: 'History',
            description: 'View payment history',
            url: '/parent/history',
            icons: [{ src: '/icon-192.png', sizes: '192x192' }],
          },
        ],
      },
      workbox: {
        // Cache strategies:
        runtimeCaching: [
          {
            // Cache API responses for parent dashboard & history
            urlPattern: /\/api\/parent\/.*/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'parent-api-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60, // 1 hour
              },
              networkTimeoutSeconds: 5,
            },
          },
          {
            // Cache static assets
            urlPattern: /\.(js|css|png|svg|ico|woff2?)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'static-assets',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
              },
            },
          },
        ],
        // Pre-cache all app pages
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 50,
            },
            {
              name: 'vendor-sentry',
              test: /node_modules[\\/]@sentry(?:-internal)?[\\/]/,
              priority: 40,
            },
            {
              name: 'vendor-query',
              test: /node_modules[\\/]@tanstack[\\/]/,
              priority: 40,
            },
            {
              name: 'vendor-charts',
              test: /node_modules[\\/](recharts|d3-.*|victory-vendor|decimal\.js-light|es-toolkit)[\\/]/,
              priority: 35,
            },
            {
              name: 'vendor-state',
              test: /node_modules[\\/](axios|zustand)[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-forms',
              test: /node_modules[\\/](react-hook-form|sonner)[\\/]/,
              priority: 30,
            },
          ],
        },
      },
    },
  },
});
