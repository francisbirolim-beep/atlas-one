import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 15

type Saude = { banco: 'ok' | 'lento' | 'parado'; ms: number; em: string }
let ultima: { quando: number; dado: Saude } | null = null, andando: Promise<Saude> | null = null

async function medir(): Promise<Saude> {
  const ini = Date.now(), chave = process.env.SUPABASE_SECRET_KEY || ''
  let certo = false
  try {
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/empresas?select=id&limit=1`, { headers: { apikey: chave, Authorization: `Bearer ${chave}` }, cache: 'no-store', signal: AbortSignal.timeout(8000) })
    certo = r.ok; await r.body?.cancel()
  } catch { /* sem resposta no prazo conta como parado */ }
  const ms = Date.now() - ini
  return { banco: !certo ? 'parado' : ms > 2500 ? 'lento' : 'ok', ms, em: new Date().toISOString() }
}
// Público de propósito: diz só se o banco responde, para a página Deu problema abrir sem login. Uma medida a cada 10 segundos, no máximo.
export async function GET() {
  if (!ultima || Date.now() - ultima.quando > 10_000) {
    andando ||= medir().then(dado => { ultima = { quando: Date.now(), dado }; return dado }).finally(() => { andando = null })
    await andando
  }
  return NextResponse.json(ultima!.dado, { headers: { 'Cache-Control': 'no-store' } })
}
