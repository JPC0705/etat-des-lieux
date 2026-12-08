import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { readFileSync } from 'node:fs'

const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version as string
const construit = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })

// HTTPS=1 npm run dev : HTTPS local (certificat auto-signé), nécessaire pour tester sur le téléphone
// car l'empreinte SHA-256 et les identifiants utilisent des API réservées aux pages sécurisées.
export default defineConfig({
  base: './',
  // Version affichée dans l'application (accueil et sauvegarde)
  define: { __APP_VERSION__: JSON.stringify(`${version} · ${construit}`) },
  server: { host: true }, // accessible depuis le téléphone sur le même Wi-Fi
  plugins: [
    react(),
    ...(process.env.HTTPS ? [basicSsl()] : []),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'État des lieux',
        short_name: 'État des lieux',
        description: "États des lieux d'entrée et de sortie, hors ligne",
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f4f5f7',
        theme_color: '#1f3a8a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], maximumFileSizeToCacheInBytes: 5 * 1024 * 1024 },
    }),
  ],
})
