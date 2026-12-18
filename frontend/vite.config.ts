import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const proxy = { '/api': { target: process.env.API_TARGET || 'http://127.0.0.1:8000' } }
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy, strictPort: true },
  preview: { proxy, strictPort: true },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], restoreMocks: true },
})
