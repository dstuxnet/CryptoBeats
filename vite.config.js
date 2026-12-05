import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: [
      '@supabase/supabase-js',
      '@aws-sdk/client-s3',
      'jszip'
    ],
    exclude: ['@siafoundation/sia-storage']
  },
  server: {
    allowedHosts: true,
    // Configuración para que el HMR funcione a través de Cloudflare Tunnel
    hmr: {
      protocol: 'wss',
      clientPort: 443
    }
  }
})