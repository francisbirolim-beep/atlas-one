import type { Metadata, Viewport } from 'next'
import './globals.css'
import './atlas-professional.css'
import './atlas-home-approved.css'
import './atlas-kanban-mobile.css'
import './atlas-medicao-professional.css'
import './atlas-producao-professional.css'
import './atlas-setor-professional.css'
import './atlas-engenharia-professional.css'
import './atlas-theme.css'
import './atlas-visual-v2.css'
import './mobile-bottom-safe.css'
import './whatsapp-preview.css'
import AuthGate from '@/components/AuthGate'
import SincronizadorOffline from '@/components/SincronizadorOffline'
import UppercaseInputProvider from '@/components/system/UppercaseInputProvider'
import FechamentoAutomatico from '@/components/FechamentoAutomatico'
import GuardaTeste from '@/components/GuardaTeste'
import AvisoModoTeste from '@/components/AvisoModoTeste'
import BotaoChatGlobal from '@/components/BotaoChatGlobal'
import AtlasChatAtalhoPiloto from '@/components/AtlasChatAtalhoPiloto'

export const metadata: Metadata = {
  title: 'Atlas One - Esquadrifácio',
  description: 'Sistema de Orçamento Inteligente',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Atlas One',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: '#182444',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <UppercaseInputProvider>
          <AuthGate>{children}</AuthGate>
        </UppercaseInputProvider>
        <GuardaTeste />
        <AvisoModoTeste />
        <BotaoChatGlobal />
        <AtlasChatAtalhoPiloto />
        <SincronizadorOffline />
        <FechamentoAutomatico />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function () {
                  navigator.serviceWorker
                    .register('/sw.js', { updateViaCache: 'none' })
                    .then(function (registration) {
                      registration.update().catch(function () {})
                    })
                    .catch(function () {})
                })
              }
            `,
          }}
        />
      </body>
    </html>
  )
}
