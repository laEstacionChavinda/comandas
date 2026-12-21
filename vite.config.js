import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Comandas La Estación',
        short_name: 'Comandas',
        lang: 'es-MX',
        display: 'standalone',
        theme_color: '#1f3a34',
        background_color: '#f7f6f2',
        icons: []
      }
    })
  ]
})
