import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config' // importé : apporte aussi le type de la clé « test »
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './', // chargé en file:// par Electron
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  test: { environment: 'node', exclude: [...configDefaults.exclude, 'local/**'] }, // local/ : scripts sur données perso, lancés à la main
})
