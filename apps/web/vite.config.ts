import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, path.resolve(import.meta.dirname, '../..'), 'AIOS_API_URL')
  const apiTarget = env.AIOS_API_URL ?? 'http://127.0.0.1:4480'

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': path.resolve(import.meta.dirname, './src') },
    },
    server: {
      // 127.0.0.1 cố định (không để Vite chọn [::1]): GenBot mặc định chỉ cho http://127.0.0.1:5273 nhúng.
      host: '127.0.0.1',
      port: 5273,
      strictPort: true,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: false },
      },
    },
  }
})
