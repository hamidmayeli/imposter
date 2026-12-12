import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import yaml2 from 'vite-plugin-yaml2';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  // Explicitly bind to all interfaces so Dev Container / Docker port forwarding works
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  plugins: [
    react(),
    tailwindcss(),
    yaml2(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // fonts must be precached so both themes work offline
        globPatterns: ['**/*.{js,css,html,woff2}'],
      },
      manifest: {
        name: 'imposter',
        short_name: 'Imposter',
        start_url: '.',
        display: 'standalone',
        background_color: '#ece0c6',
        theme_color: '#ece0c6',
        description: 'A spy party game for friends.',
        icons: [
          {
            src: 'icon.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
          },
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
    }),
  ],
})
