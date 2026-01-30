import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    emptyOutDir: true,
  },
  server: {
    port: 3000,
    open: true,
    // Cấu hình Proxy cho Local Development
    // Khi bạn gọi /api/proxy từ React, Vite sẽ chuyển tiếp nó đến Netlify Dev Server (thường là port 8888)
    // Yêu cầu: Chạy bằng lệnh `netlify dev` thay vì `npm run dev` để có môi trường serverless giả lập.
    proxy: {
      '/api/proxy': {
        target: 'http://localhost:8888',
        changeOrigin: true,
        secure: false,
      }
    }
  }
});