'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import AssistenteCliente360 from '@/components/clientes/AssistenteCliente360'

// Assistente do cliente em todas as telas do Cliente 360 (regra do Francis, 21/12/2026).
// Fica no layout para a conversa continuar aberta ao trocar de tela dentro do mesmo cliente.
// Recibos são telas de impressão: ali o botão não aparece.
export default function Cliente360Layout({ children, params }: { children: ReactNode; params: { id: string } }) {
  const pathname = usePathname() || ''
  const impressao = pathname.includes('/recibo/')
  return (
    <>
      {children}
      {!impressao && params?.id && <AssistenteCliente360 clienteId={params.id} />}
    </>
  )
}
