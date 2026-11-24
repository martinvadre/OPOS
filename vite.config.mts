import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command, mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'opos-local-icons',
      transformIndexHtml(html) {
        if (command !== 'serve' && mode !== 'local-preview') return html
        return html.replaceAll('/assets/opos-live-icon-', '/assets/opos-icon-')
          .replace('/assets/app.webmanifest?v=4', '/assets/app-local.webmanifest?v=3')
      },
    },
  ],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
}))
