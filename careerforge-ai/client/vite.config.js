import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'CareerForge AI',
        short_name: 'CareerForge',
        start_url: '/',
        display: 'standalone',
        background_color: '#f8fafc',
        theme_color: '#152a25',
        icons: [{ src: '/careerforge.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': [
            'react',
            'react-dom',
            'react-router-dom',
            '@reduxjs/toolkit',
            'react-redux',
          ],
          charts: ['recharts'],
        },
      },
    },
  },
  server: { port: 5173 },
});
