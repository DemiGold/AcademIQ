import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa' // <-- Add this

export default defineConfig({
  plugins: [
    react(),
    VitePWA({ // <-- Add this block
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'AcademIQ',
        short_name: 'AcademIQ',
        description: 'Practice past-question-style exams for UNILAG in a real CBT environment.',
        theme_color: '#1A5276', // Your brand primary color
        background_color: '#0A1628', // Your brand dark background
        display: 'standalone',
        icons: [
          {
            src: 'icons/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'icons/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'icons/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable' // Helps it look good on Android
          }
        ]
      }
    })
  ],
})