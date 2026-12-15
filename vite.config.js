import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages serves a project site from /<repo>/, so builds use that base
// while the dev server stays at the root. Set BASE_PATH to deploy elsewhere.
export default defineConfig(({ command }) => ({
  base: process.env.BASE_PATH || (command === 'build' ? '/recall/' : '/'),
  plugins: [
    react(),
    tailwindcss(),
  ],
  worker: {
    format: 'es',
  },
}))
