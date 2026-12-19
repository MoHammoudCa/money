import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// relative base so the same build works on GitHub Pages under /repo-name/
export default defineConfig({
  base: './',
  plugins: [react()],
})
