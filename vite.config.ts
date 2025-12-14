import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // React core libraries
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router')) {
            return 'react-vendor';
          }
          // Firebase (large library)
          if (id.includes('node_modules/firebase')) {
            return 'firebase-vendor';
          }
          // React Icons (can be large)
          if (id.includes('node_modules/react-icons')) {
            return 'icons-vendor';
          }
          // Email and communication services
          if (id.includes('node_modules/@emailjs')) {
            return 'email-vendor';
          }
        },
      },
    },
  },
})
