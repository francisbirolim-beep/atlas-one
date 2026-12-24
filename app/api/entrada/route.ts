import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarPonto, podeAprovarPonto } from '@/lib/rhPontoServer'
import { erroRH, okRH } from '@/lib/rhRotaServer'
import { APPS_TESTE, type Teste } from '@/lib/testeLogin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Diz quais aplicativos aparecem na entrada. Só organiza a tela: cada aplicativo confere a própria permissão no servidor.
export async function GET(req: NextRequest) {
  const a = await autenticarPonto(req, false, APPS_TESTE); if (a.negado) return a.negado
  if (a.u.soPonto) return okRH({ nome: a.u.nome, sistema: false, chat: false, ponto: true })
  if (a.u.teste) {
    const t = await supabaseAdmin.from('usuarios_teste').select('apps,convertido_em').eq('usuario_id', a.u.id).maybeSingle()
    if (t.error || !t.data) return erroRH('Não foi possível conferir os seus acessos.', 503)
    const apps = (t.data as Teste).apps
    if (!t.data.convertido_em) return okRH({ nome: a.u.nome, sistema: apps.includes('sistema'), chat: apps.includes('chat'), ponto: apps.includes('ponto') })
  }
  const p = await supabaseAdmin.from('rh_ponto_participantes').select('id').eq('empresa_id', a.u.empresa_id).eq('usuario_id', a.u.id).eq('ativo', true).maybeSingle()
  // Falha no ponto não pode esconder o Atlas de quem já usa.
  if (p.error) { console.error('Entrada', p.error); return okRH({ nome: a.u.nome, sistema: true, chat: true, ponto: false }) }
  return okRH({ nome: a.u.nome, sistema: true, chat: true, ponto: Boolean(p.data) || await podeAprovarPonto(a.u).catch(() => false) })
}
