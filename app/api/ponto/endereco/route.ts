import { NextRequest } from 'next/server'
import { enderecoDoGps } from '@/lib/enderecoGps'
import { autenticarPonto } from '@/lib/rhPontoServer'
import { okRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Mostra a rua na tela da batida. Nada é gravado aqui. POST para a posição não ficar no endereço da página.
export async function POST(req: NextRequest) {
  const a = await autenticarPonto(req); if (a.negado) return a.negado
  const b = await req.json().catch(() => ({}))
  return okRH({ endereco: typeof b?.lat === 'number' && typeof b?.lng === 'number' ? await enderecoDoGps(b.lat, b.lng) : null })
}
