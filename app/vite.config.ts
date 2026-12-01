/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './', // chargé en file:// par Electron
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  test: { environment: 'node' },
})
