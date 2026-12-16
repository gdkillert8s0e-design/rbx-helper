import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: mode === 'electron' ? './' : '/',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        docs: 'docs/index.html',
        start: 'start/index.html',
      },
    },
  },
  server: { host: true, allowedHosts: true },
  preview: { host: true, allowedHosts: true },
}))
