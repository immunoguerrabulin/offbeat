import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: { input: { main: 'index.html', study: 'study/index.html' } },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
})
