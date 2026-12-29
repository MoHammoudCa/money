import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The page may only run its own code and only talk to Google's script service.
// The passcode is kept in the browser, so this limits what a bad package or a slip in the code could do with it.
// Left out of `npm run dev`, which needs inline scripts to reload.
const csp = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    injectTo: 'head-prepend',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        "connect-src 'self' https://script.google.com https://script.googleusercontent.com",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ].join('; '),
    },
  }],
}

// relative base so the same build works on GitHub Pages under /repo-name/
export default defineConfig({
  base: './',
  plugins: [react(), csp],
})
