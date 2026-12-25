import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Noms des fichiers de l'application, laissés dans la page pour public/recovery.js : si une session est probable, ils
// se téléchargent en même temps que la coque au lieu d'attendre qu'elle s'exécute.
export const appPreload = () => ({
  name: 'btp-app-preload',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      if (!bundle) return undefined
      const chunks = Object.values(bundle).filter(file => file.type === 'chunk')
      const app = chunks.find(file => file.facadeModuleId?.replaceAll('\\', '/').endsWith('/src/App.jsx'))
      if (!app) throw new Error('App.jsx doit rester un fichier séparé de la coque.')
      const entry = chunks.find(file => file.isEntry)
      const files = new Set([app.fileName])
      for (const name of files) bundle[name]?.imports?.forEach(file => { if (file !== entry?.fileName && bundle[file]) files.add(file) })
      return [{ tag: 'meta', attrs: { name: 'btp-app', content: [...files].map(file => `/${file}`).join(' ') }, injectTo: 'head-prepend' }]
    },
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), appPreload()],
})
