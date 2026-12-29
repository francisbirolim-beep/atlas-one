import type { Metadata } from 'next'
export const metadata: Metadata = {
  title: 'Ponto Atlas',
  manifest: '/ponto.webmanifest',
  appleWebApp: { capable: true, title: 'Ponto Atlas', statusBarStyle: 'default' },
}
export default function Layout({ children }: { children: React.ReactNode }) { return children }
