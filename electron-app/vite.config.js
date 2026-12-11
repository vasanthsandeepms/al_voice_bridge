import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Served by the app's local server at "/", so absolute asset paths are fine.
  build: { outDir: 'dist' },
})
