import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// HTTPS нужен даже в разработке: без него iPhone не даст доступ к камере.
// Запуск для телефонов в той же сети: npm run dev -- --host
export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    command === 'serve' && process.env.NO_SSL !== '1' ? basicSsl() : null,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Шахматы рядом',
        short_name: 'Шахматы',
        description: 'Шахматы вдвоём без интернета',
        lang: 'ru',
        theme_color: '#13245a',
        background_color: '#f5f7fc',
        display: 'standalone',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,wasm,woff2}'], navigateFallback: 'index.html' },
    }),
  ],
}))
