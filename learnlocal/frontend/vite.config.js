import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'icons/*.png'],
      manifest: false,
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^http.*\/api\/feature1\/languages/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'api-languages',
              expiration: { maxAgeSeconds: 86400 },
            },
          },
        ],
        navigateFallback: '/index.html',
        // /api/* is proxied by _worker.js, /landing* is the static landing
        // page loaded in an iframe with ?theme=. Without this exclusion the
        // service worker serves index.html for those navigations (the query
        // string breaks the precache match), leaving repeat visitors with a
        // blank landing page while first-time visitors work fine.
        navigateFallbackDenylist: [/^\/api/, /^\/landing/],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
              return 'vendor-react'
            }
            if (id.includes('workbox') || id.includes('vite-plugin-pwa')) {
              return 'vendor-pwa'
            }
            return 'vendor'
          }
        },
      },
    },
  }
})
