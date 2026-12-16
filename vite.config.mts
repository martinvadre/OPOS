import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Beta deploys use the white-background icons. Production keeps the blue live
// icons because Vercel sets VERCEL_GIT_COMMIT_REF to the deployed branch.
// Merging beta into main does not change the source links.
function deploymentRef() {
  if (process.env.VERCEL_GIT_COMMIT_REF) return process.env.VERCEL_GIT_COMMIT_REF
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

function useWhiteIcons(command: string, mode: string) {
  if (command === 'serve' || mode === 'local-preview') return 'local'
  if (command === 'build' && deploymentRef() === 'beta') return 'beta'
  return ''
}

export default defineConfig(({ command, mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'opos-deployment-icons',
      transformIndexHtml(html) {
        const icons = useWhiteIcons(command, mode)
        if (!icons) return html
        const next = html.replaceAll('/assets/opos-live-icon-', '/assets/opos-icon-')
        if (icons === 'local') return next.replace('/assets/app.webmanifest?v=4', '/assets/app-local.webmanifest?v=3')
        return next
      },
      closeBundle: {
        order: 'post',
        handler() {
          if (useWhiteIcons(command, mode) !== 'beta') return
          const manifest = path.resolve(import.meta.dirname, 'dist/assets/app.webmanifest')
          const text = fs.readFileSync(manifest, 'utf8')
          if (!text.includes('opos-live-icon-')) throw new Error('Beta build did not find live icons in app.webmanifest')
          fs.writeFileSync(manifest, text.replaceAll('opos-live-icon-', 'opos-icon-'))
        },
      },
    },
  ],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
}))
