import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarPonto } from '@/lib/rhPontoServer'
import { erroRH, okRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Guarda quando a pessoa leu o aviso sobre foto e localização. É ciência do aviso, não consentimento.
export async function POST(req: NextRequest) {
  const a = await autenticarPonto(req, true); if (a.negado) return a.negado
  const { error } = await supabaseAdmin.from('rh_ponto_participantes').update({ aviso_foto_local_em: new Date().toISOString() }).eq('empresa_id', a.u.empresa_id).eq('usuario_id', a.u.id).eq('ativo', true).is('aviso_foto_local_em', null)
  if (error) { console.error('Ponto ciência', error); return erroRH('Não foi possível guardar a leitura do aviso.', 500) }
  return okRH({})
}
