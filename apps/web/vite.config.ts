import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const API_TARGET = process.env.AIOS_API_URL ?? 'http://127.0.0.1:4580'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: {
    // 127.0.0.1 cố định (không để Vite chọn [::1]): GenBot mặc định chỉ cho http://127.0.0.1:5273 nhúng; Bluewind OS chạy cổng 5373 để không đụng Founder OS.
    host: '127.0.0.1',
    port: 5373,
    strictPort: true,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: false },
    },
  },
})
