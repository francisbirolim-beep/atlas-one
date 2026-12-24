import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// Público de propósito: só devolve o código da versão publicada, para o navegador saber se precisa atualizar.
export async function GET() {
  return NextResponse.json({ versao: process.env.NEXT_PUBLIC_ATLAS_VERSAO || '' }, { headers: { 'Cache-Control': 'no-store' } })
}
