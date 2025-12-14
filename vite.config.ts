import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: {
          // React core libraries
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          // Firebase (large library)
          'firebase-vendor': ['firebase'],
          // React Icons (can be large)
          'icons-vendor': ['react-icons/fa', 'react-icons/lu'],
          // Email and communication services
          'email-vendor': ['@emailjs/browser'],
        },
      },
    },
  },
})
