import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'https://localhost:8443',
        changeOrigin: true,
        secure: false,
      },
      '/authorize': {
        target: 'http://localhost:8082',
        changeOrigin: true,
        secure: false,
      },
      '/auth': {
        target: 'http://localhost:8082',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/auth/, ''),
      },
      '/logout': {
        target: 'http://localhost:8082',
        changeOrigin: true,
        secure: false,
      },
      '/admin/users': {
        target: 'http://localhost:8081',
        changeOrigin: true,
        secure: false,
      },
      '/admin/clients': {
        target: 'http://localhost:8082',
        changeOrigin: true,
        secure: false,
      },
      '/admin/keys': {
        target: 'http://localhost:8084',
        changeOrigin: true,
        secure: false,
      },
      '/jwks': {
        target: 'http://localhost:8084',
        changeOrigin: true,
        secure: false,
      }
    }
  }
})
