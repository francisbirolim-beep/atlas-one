import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarPonto, podeAprovarPonto } from '@/lib/rhPontoServer'
import { erroRH, okRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Diz quais aplicativos aparecem na entrada. Só organiza a tela: cada aplicativo confere a própria permissão no servidor.
export async function GET(req: NextRequest) {
  const a = await autenticarPonto(req); if (a.negado) return a.negado
  if (a.u.soPonto) return okRH({ nome: a.u.nome, sistema: false, chat: false, ponto: true })
  const p = await supabaseAdmin.from('rh_ponto_participantes').select('id').eq('empresa_id', a.u.empresa_id).eq('usuario_id', a.u.id).eq('ativo', true).maybeSingle()
  // Falha no ponto não pode esconder o Atlas de quem já usa.
  if (p.error) { console.error('Entrada', p.error); return okRH({ nome: a.u.nome, sistema: true, chat: true, ponto: false }) }
  return okRH({ nome: a.u.nome, sistema: true, chat: true, ponto: Boolean(p.data) || await podeAprovarPonto(a.u).catch(() => false) })
}
